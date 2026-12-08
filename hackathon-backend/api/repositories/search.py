# 2.3 検索・閲覧（A-21〜A-23）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB から行を取ってくるだけ。アプリのルール（fit を効かせるか など）は services に書く
#
# 「サイズに合う」の判定（docs/05 3章 A-21、docs/04 size_charts）:
#   足長が、出品のサイズの行（size_charts）の foot_length_min〜foot_length_max に入っていれば合う。
#   使う表は「モデル独自の表があればそれ、なければブランド共通の表（model_id が NULL）」

from sqlalchemy import Select, and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from api.models import (
    Brand,
    Listing,
    ListingImage,
    ModelPurpose,
    Purpose,
    ShoeModel,
    SizeChart,
    User,
)

ON_SALE = "on_sale"


# ===== サイズ表（どの表を使うか） =====


def _chart_of_model(chart: type[SizeChart], model_id, brand_id):
    """「そのモデルに使うサイズ表の行」かどうかの条件

    - モデル独自の行（chart.model_id == モデル）なら使う
    - ブランド共通の行は、そのモデル独自の表が1行もないときだけ使う
    model_id・brand_id には、数字でも、外側の問い合わせの列（ShoeModel.id など）でも渡せる
    """
    own = aliased(SizeChart)
    # correlate(ShoeModel): 入れ子の EXISTS の中でも、ShoeModel は「外側の問い合わせのモデル」を指す。
    # 書かないと、一番内側に shoe_models が別に足され、「どれか1つのモデルに独自の表があるか」に
    # なってしまう（値で渡したとき＝A-22・A-23 には ShoeModel が出てこないので影響しない）
    has_own_chart = exists().where(own.model_id == model_id).correlate(ShoeModel)
    return or_(
        chart.model_id == model_id,
        and_(chart.model_id.is_(None), chart.brand_id == brand_id, ~has_own_chart),
    )


def _listing_fits(foot_length: float):
    """出品（Listing と ShoeModel を結んだ行）が、足長 foot_length に合うかの条件"""
    chart = aliased(SizeChart)
    return exists().where(
        _chart_of_model(chart, ShoeModel.id, ShoeModel.brand_id),
        chart.size_label == Listing.size_label,
        chart.foot_length_min <= foot_length,
        chart.foot_length_max >= foot_length,
    ).correlate(ShoeModel, Listing)


async def find_size_chart(db: AsyncSession, model: ShoeModel) -> list[SizeChart]:
    """そのモデルに使うサイズ表の行を全部。小さいサイズの順"""
    result = await db.execute(
        select(SizeChart)
        .where(_chart_of_model(SizeChart, model.id, model.brand_id))
        .order_by(SizeChart.size_cm, SizeChart.foot_length_min, SizeChart.id)
    )
    return list(result.scalars().all())


# ===== A-21 モデルの検索 =====


def _filter_listings(
    query: Select,
    condition: list[str] | None,
    price_min: int | None,
    price_max: int | None,
) -> Select:
    """出品そのものの条件（出品中・状態・価格）。モデルのカードにも「その他」にも同じように効く"""
    query = query.where(Listing.status == ON_SALE)
    if condition:
        query = query.where(Listing.condition_rank.in_(condition))
    if price_min is not None:
        query = query.where(Listing.price >= price_min)
    if price_max is not None:
        query = query.where(Listing.price <= price_max)
    return query


async def search_models(
    db: AsyncSession,
    *,
    keyword: str | None,
    purpose_id: int | None,
    condition: list[str] | None,
    brand_id: int | None,
    price_min: int | None,
    price_max: int | None,
    fit_foot_length: float | None,
    sort: str,
    offset: int,
    limit: int,
) -> tuple[int, list[tuple[ShoeModel, str, int, int]]]:
    """条件に合う出品があるモデルを探す

    返す形: (全件数, [(モデル, ブランド名, 一番安い価格, 出品の数), ...])
    - 一番安い価格・出品の数は、条件に合う出品だけで数える
    - fit_foot_length が None なら「サイズに合う」で絞らない
    """
    min_price = func.min(Listing.price).label("min_price")
    listing_count = func.count(Listing.id).label("listing_count")
    newest_at = func.max(Listing.created_at)

    query = (
        select(ShoeModel, Brand.name, min_price, listing_count)
        .join(Listing, Listing.model_id == ShoeModel.id)
        .join(Brand, Brand.id == ShoeModel.brand_id)
    )
    query = _filter_listings(query, condition, price_min, price_max)
    if keyword:
        # autoescape=True: keyword の中の % や _ を「どんな文字でも」の意味にせず、そのままの文字として探す
        query = query.where(
            or_(
                ShoeModel.name.contains(keyword, autoescape=True),
                Brand.name.contains(keyword, autoescape=True),
                ShoeModel.model_code.contains(keyword, autoescape=True),
            )
        )
    if brand_id is not None:
        query = query.where(ShoeModel.brand_id == brand_id)
    if purpose_id is not None:
        # モデルの用途のどれか1つが合えばよい（docs/05 3章 A-21）
        query = query.where(
            exists().where(
                ModelPurpose.model_id == ShoeModel.id, ModelPurpose.purpose_id == purpose_id
            )
        )
    if fit_foot_length is not None:
        query = query.where(_listing_fits(fit_foot_length))
    query = query.group_by(ShoeModel.id, Brand.name)

    # 全件数: 上の「モデルごとにまとめた結果」が何行あるか
    total = await db.scalar(select(func.count()).select_from(query.subquery()))

    if sort == "newest":
        # 新着順: そのモデルの出品のうち、一番新しい出品の日時の順
        query = query.order_by(newest_at.desc(), ShoeModel.id.desc())
    else:
        query = query.order_by(min_price, ShoeModel.id)
    result = await db.execute(query.offset(offset).limit(limit))
    rows = [(model, brand_name, low, count) for model, brand_name, low, count in result.all()]
    return total or 0, rows


async def search_other_listings(
    db: AsyncSession,
    *,
    keyword: str | None,
    purpose_id: int | None,
    condition: list[str] | None,
    price_min: int | None,
    price_max: int | None,
    sort: str,
    limit: int,
) -> list[Listing]:
    """「その他」の出品（model_id が NULL）を探す。sort の順に最大 limit 件"""
    query = select(Listing).where(Listing.model_id.is_(None))
    query = _filter_listings(query, condition, price_min, price_max)
    if keyword:
        query = query.where(
            or_(
                Listing.other_brand_name.contains(keyword, autoescape=True),
                Listing.other_model_name.contains(keyword, autoescape=True),
            )
        )
    if purpose_id is not None:
        query = query.where(Listing.other_purpose_id == purpose_id)
    if sort == "newest":
        query = query.order_by(Listing.created_at.desc(), Listing.id.desc())
    else:
        query = query.order_by(Listing.price, Listing.id)
    result = await db.execute(query.limit(limit))
    return list(result.scalars().all())


# ===== モデル・出品を1件ずつ =====


async def find_model_with_brand(db: AsyncSession, model_id: int) -> tuple[ShoeModel, str] | None:
    """モデルとブランド名。なければ None"""
    result = await db.execute(
        select(ShoeModel, Brand.name)
        .join(Brand, Brand.id == ShoeModel.brand_id)
        .where(ShoeModel.id == model_id)
    )
    row = result.first()
    return (row[0], row[1]) if row else None


async def find_on_sale_listings_by_model(db: AsyncSession, model_id: int) -> list[Listing]:
    """そのモデルの出品中（on_sale）の出品を全サイズ分。安い順（同じ価格なら id の順）"""
    result = await db.execute(
        select(Listing)
        .where(Listing.model_id == model_id, Listing.status == ON_SALE)
        .order_by(Listing.price, Listing.id)
    )
    return list(result.scalars().all())


async def find_listing(db: AsyncSession, listing_id: int) -> Listing | None:
    """出品を1件。なければ None（status は問わない）"""
    return await db.get(Listing, listing_id)


async def find_user(db: AsyncSession, user_id: int) -> User | None:
    """会員を1人（出品者のニックネーム用）"""
    return await db.get(User, user_id)


async def find_images(db: AsyncSession, listing_id: int) -> list[ListingImage]:
    """出品の写真を全部。表示の順番（sort_order）"""
    result = await db.execute(
        select(ListingImage)
        .where(ListingImage.listing_id == listing_id)
        .order_by(ListingImage.sort_order, ListingImage.id)
    )
    return list(result.scalars().all())


# ===== 一覧に付ける値をまとめて取る（1件ずつ DB に聞くと往復が増えるため） =====


async def find_purpose_names_by_models(
    db: AsyncSession, model_ids: list[int]
) -> dict[int, list[str]]:
    """モデルごとの用途の名前。{モデルの ID: [用途の名前, ...]}（用途の ID の順）"""
    if not model_ids:
        return {}
    result = await db.execute(
        select(ModelPurpose.model_id, Purpose.name)
        .join(Purpose, Purpose.id == ModelPurpose.purpose_id)
        .where(ModelPurpose.model_id.in_(model_ids))
        .order_by(ModelPurpose.model_id, Purpose.id)
    )
    names: dict[int, list[str]] = {}
    for model_id, name in result.all():
        names.setdefault(model_id, []).append(name)
    return names


async def find_purpose_names(db: AsyncSession, purpose_ids: list[int]) -> dict[int, str]:
    """用途の ID → 名前（「その他」の出品の用途用）"""
    if not purpose_ids:
        return {}
    result = await db.execute(select(Purpose.id, Purpose.name).where(Purpose.id.in_(purpose_ids)))
    return {purpose_id: name for purpose_id, name in result.all()}


async def find_thumbnails(db: AsyncSession, listing_ids: list[int]) -> dict[int, str]:
    """出品ごとのサムネイルの URL。{出品の ID: URL}。写真がない出品は入らない

    通常の写真（normal）の先頭（sort_order が一番小さいもの）を使う。
    通常の写真がなければ、サイズタグの写真を使う
    """
    if not listing_ids:
        return {}
    result = await db.execute(
        select(ListingImage.listing_id, ListingImage.url)
        .where(ListingImage.listing_id.in_(listing_ids))
        # kind == "size_tag" は、False（0）→ True（1）の順なので、normal が先に来る
        .order_by(
            ListingImage.listing_id,
            ListingImage.kind == "size_tag",
            ListingImage.sort_order,
            ListingImage.id,
        )
    )
    thumbnails: dict[int, str] = {}
    for listing_id, url in result.all():
        thumbnails.setdefault(listing_id, url)  # 各出品の最初の1枚だけ
    return thumbnails


# 2.3 検索・閲覧（A-21〜A-23）の処理の中身（docs/06 3章の services）
# アプリのルールはここに書く:
# - 「サイズに合う」で絞るのは、ログインして足の情報がある人が fit=true を送ったときだけ
# - 「その他」の出品は、fit が効いているとき・ブランドを指定したときは出さない
# - ないモデル・出品なら 404
# いくつものテーブルから値を集めるので、返す形（schemas の型）もここで作る

from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.models import Listing, User
from api.repositories import search as search_repository
from api.schemas import (
    ListingDetailResponse,
    ListingImageItem,
    ModelDetailResponse,
    ModelListingItem,
    ModelSearchItem,
    ModelSearchParams,
    ModelSearchResponse,
    OtherListingItem,
    SizeChartItem,
)
from api.services import users as users_service

# 「その他」の出品を返す最大の件数（docs/05 3章 A-21）
OTHER_LISTINGS_LIMIT = 20


async def _my_foot_length(db: AsyncSession, user: User | None) -> float | None:
    """ログイン中の人の足長。ゲスト・足の情報が未登録の人は None"""
    if user is None:
        return None
    profile = await users_service.get_foot_profile(db, user)
    return profile.foot_length if profile else None


def _fits(foot_length: float, foot_length_min: float, foot_length_max: float) -> bool:
    return foot_length_min <= foot_length <= foot_length_max


# ===== A-21 モデルの検索 =====


async def search_models(
    db: AsyncSession, params: ModelSearchParams, user: User | None
) -> ModelSearchResponse:
    foot_length = await _my_foot_length(db, user)
    # fit=true でも、足長が分からない人（ゲスト・未登録）は絞り込まない（docs/05 3章 A-21）
    fit_applied = params.fit and foot_length is not None

    total, rows = await search_repository.search_models(
        db,
        keyword=params.keyword,
        purpose_id=params.purpose_id,
        condition=params.condition,
        brand_id=params.brand_id,
        price_min=params.price_min,
        price_max=params.price_max,
        fit_foot_length=foot_length if fit_applied else None,
        sort=params.sort,
        offset=(params.page - 1) * params.per_page,
        limit=params.per_page,
    )
    purpose_names = await search_repository.find_purpose_names_by_models(
        db, [model.id for model, *_ in rows]
    )
    items = [
        ModelSearchItem(
            model_id=model.id,
            brand_name=brand_name,
            model_name=model.name,
            image_url=model.image_url,
            purpose_names=purpose_names.get(model.id, []),
            min_price=min_price,
            listing_count=listing_count,
        )
        for model, brand_name, min_price, listing_count in rows
    ]

    # 「その他」の出品: cm に直せず合うか分からないので、fit が効いているときは空。
    # ブランドを指定したときも空（「その他」はブランドのマスタにないため）
    other_listings: list[OtherListingItem] = []
    if not fit_applied and params.brand_id is None:
        others = await search_repository.search_other_listings(
            db,
            keyword=params.keyword,
            purpose_id=params.purpose_id,
            condition=params.condition,
            price_min=params.price_min,
            price_max=params.price_max,
            sort=params.sort,
            limit=OTHER_LISTINGS_LIMIT,
        )
        other_listings = await _to_other_listing_items(db, others)

    return ModelSearchResponse(
        total=total, fit_applied=fit_applied, items=items, other_listings=other_listings
    )


async def _to_other_listing_items(
    db: AsyncSession, listings: list[Listing]
) -> list[OtherListingItem]:
    purpose_names = await search_repository.find_purpose_names(
        db, [listing.other_purpose_id for listing in listings if listing.other_purpose_id]
    )
    thumbnails = await search_repository.find_thumbnails(db, [listing.id for listing in listings])
    return [
        OtherListingItem(
            listing_id=listing.id,
            brand_name=listing.other_brand_name or "",
            model_name=listing.other_model_name or "",
            purpose_names=_other_purpose_names(listing, purpose_names),
            size_label=listing.size_label,
            condition_rank=listing.condition_rank,
            price=listing.price,
            thumbnail_url=thumbnails.get(listing.id),
        )
        for listing in listings
    ]


def _other_purpose_names(listing: Listing, names: dict[int, str]) -> list[str]:
    """「その他」の出品の用途: 選んだ用途1つだけの配列"""
    if listing.other_purpose_id in names:
        return [names[listing.other_purpose_id]]
    return []


# ===== A-22 モデル詳細 =====


async def get_model(db: AsyncSession, model_id: int, user: User | None) -> ModelDetailResponse:
    found = await search_repository.find_model_with_brand(db, model_id)
    if found is None:
        raise AppError(404, "NOT_FOUND", "モデルが見つかりません")
    model, brand_name = found

    chart = await search_repository.find_size_chart(db, model)

    # 合うサイズ: 足長がサイズ表の行の範囲に入るもの（小さいサイズから探して最初の1つ）
    my_fit_size = None
    foot_length = await _my_foot_length(db, user)
    if foot_length is not None:
        my_fit_size = next(
            (
                row.size_label
                for row in chart
                if _fits(foot_length, row.foot_length_min, row.foot_length_max)
            ),
            None,
        )

    listings = await search_repository.find_on_sale_listings_by_model(db, model.id)
    thumbnails = await search_repository.find_thumbnails(db, [listing.id for listing in listings])
    purpose_names = await search_repository.find_purpose_names_by_models(db, [model.id])

    return ModelDetailResponse(
        model_id=model.id,
        brand_name=brand_name,
        model_name=model.name,
        model_code=model.model_code,
        is_wide=model.is_wide,
        purpose_names=purpose_names.get(model.id, []),
        image_url=model.image_url,
        my_fit_size=my_fit_size,
        size_chart=[
            SizeChartItem(
                size_label=row.size_label,
                size_cm=row.size_cm,
                foot_length_min=row.foot_length_min,
                foot_length_max=row.foot_length_max,
            )
            for row in chart
        ],
        listings=[
            ModelListingItem(
                listing_id=listing.id,
                size_label=listing.size_label,
                size_cm=listing.size_cm,
                condition_rank=listing.condition_rank,
                price=listing.price,
                thumbnail_url=thumbnails.get(listing.id),
            )
            for listing in listings
        ],
    )


# ===== A-23 出品詳細 =====


async def get_listing(
    db: AsyncSession, listing_id: int, user: User | None
) -> ListingDetailResponse:
    listing = await search_repository.find_listing(db, listing_id)
    if listing is None:
        raise AppError(404, "NOT_FOUND", "出品が見つかりません")

    seller = await search_repository.find_user(db, listing.seller_id)
    images = await search_repository.find_images(db, listing.id)

    # 「その他」の出品とモデルの出品で、名前・用途・サイズ表の取り方が違う
    foot_length_min = foot_length_max = None
    is_my_fit = None
    is_model_verified = None
    if listing.model_id is None:
        brand_name = listing.other_brand_name or ""
        model_name = listing.other_model_name or ""
        names = await search_repository.find_purpose_names(
            db, [listing.other_purpose_id] if listing.other_purpose_id else []
        )
        purpose_names = _other_purpose_names(listing, names)
    else:
        model, brand_name = await search_repository.find_model_with_brand(db, listing.model_id)
        model_name = model.name
        is_model_verified = model.is_verified
        purpose_names = (
            await search_repository.find_purpose_names_by_models(db, [model.id])
        ).get(model.id, [])
        # 出品のサイズの行（モデル独自の表があればそれ、なければブランド共通の表）
        chart = await search_repository.find_size_chart(db, model)
        row = next((r for r in chart if r.size_label == listing.size_label), None)
        if row is not None:
            foot_length_min, foot_length_max = row.foot_length_min, row.foot_length_max
        foot_length = await _my_foot_length(db, user)
        if foot_length is not None:
            # サイズ表に行がない表記サイズなら、合うとは言えないので false
            is_my_fit = row is not None and _fits(foot_length, row.foot_length_min, row.foot_length_max)

    return ListingDetailResponse(
        listing_id=listing.id,
        model_id=listing.model_id,
        brand_name=brand_name,
        model_name=model_name,
        purpose_names=purpose_names,
        size_label=listing.size_label,
        size_cm=listing.size_cm,
        foot_length_min=foot_length_min,
        foot_length_max=foot_length_max,
        is_my_fit=is_my_fit,
        condition_rank=listing.condition_rank,
        price=listing.price,
        purchase_year=listing.purchase_year,
        item_name=listing.item_name,
        color=listing.color,
        description=listing.description,
        is_model_verified=is_model_verified,
        status=listing.status,
        seller_nickname=seller.nickname if seller else "",
        is_mine=user is not None and user.id == listing.seller_id,
        images=[ListingImageItem(url=image.url, kind=image.kind) for image in images],
    )

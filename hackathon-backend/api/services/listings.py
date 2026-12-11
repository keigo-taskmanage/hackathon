# 2.4 出品（A-31・A-33〜A-37）の処理の中身（docs/06 3章の services）
# アプリのルールはここに書く:
# - 写真は JPEG・PNG で 10MB まで
# - 予測価格は学習したモデル（api/ml/a33/）で計算する。どの入力が null でもエラーにしない（docs/05 3章 A-33）
# - モデルがあるときは、表記サイズがそのモデルのサイズ表にあること。size_cm はサイズ表から写す
# - 「その他」のときは other_brand_name・other_model_name・other_purpose_id が必須
# - 編集・削除は、自分の出品で、出品中（on_sale）のときだけ
# - 新しいモデル（A-37）は「未確認」（is_verified = false）で、用途は街歩き。同じブランドに同じ名前があれば足さない

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.ml.a33.predict_a33 import PricePredictor
from api.models import Listing, ShoeModel, User
from api.repositories import listings as listings_repository
from api.repositories import search as search_repository
from api.schemas import (
    ListingCreateRequest,
    ListingDetailResponse,
    ListingUpdateRequest,
    ModelCreateRequest,
    PricePredictionRequest,
)
from api.services import search as search_service

# ===== A-31 画像のアップロード =====

# 1枚の大きさの上限（docs/05 3章 A-31: 10MB）
MAX_IMAGE_BYTES = 10 * 1024 * 1024
# 送れる画像の種類。ファイルの先頭の決まった数バイト（マジックナンバー）で見分ける
# （ファイル名や Content-Type は送る側が自由に書けるので、中身で確かめる）
IMAGE_TYPES = [
    # (先頭のバイト, Content-Type, 拡張子)
    (b"\xff\xd8\xff", "image/jpeg", "jpg"),
    (b"\x89PNG\r\n\x1a\n", "image/png", "png"),
]


async def upload_image(file: UploadFile) -> str:
    """写真を確かめて Cloud Storage に保存し、URL を返す。JPEG・PNG、10MB まで（それ以外は 400）"""
    # 上限より1バイトだけ多く読む。読めてしまったら大きすぎる
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise AppError(400, "VALIDATION_ERROR", "入力が正しくありません（body.file）：10MB までです")
    image_type = next(((ct, ext) for magic, ct, ext in IMAGE_TYPES if data.startswith(magic)), None)
    if image_type is None:
        raise AppError(
            400, "VALIDATION_ERROR", "入力が正しくありません（body.file）：JPEG か PNG にしてください"
        )
    content_type, extension = image_type
    return await listings_repository.save_image(data, content_type, extension)


# ===== A-33 予測価格（学習したモデル。docs/05 3章 A-33、docs/07b 6章） =====
# 計算の手順そのものは api/ml/a33/predict_a33.py（②b-2 価格予測が作ったもの。ここでは書き換えない）。
# ここでは、送られた model_id から「ブランド名・型番・定価」を DB で探して渡すだけ

# 学習したモデルのファイルを置いたフォルダ（predict_a33.py・price_model.json・a33_config.json・model_map.csv）
A33_MODEL_DIR = Path(__file__).resolve().parent.parent / "ml" / "a33"

JST = timezone(timedelta(hours=9))


def _invalid(field: str, reason: str = "") -> AppError:
    """400 VALIDATION_ERROR。message に項目の名前を入れる（docs/05 1.7）"""
    return AppError(400, "VALIDATION_ERROR", f"入力が正しくありません（body.{field}）{reason}")


# 学習したモデルを読み込む。API の起動時（このファイルが読み込まれたとき）に1回だけ読み、
# あとはどのリクエストでも使い回す（読み込みは 0.2 秒ほど。ファイルがなければ API が起動しない）
_PRICE_PREDICTOR = PricePredictor(str(A33_MODEL_DIR))


async def predict_price(db: AsyncSession, request: PricePredictionRequest) -> int:
    # 「その他」（model_id が null）は、ブランド名・型番・定価をどれも None にして渡す
    brand_name = model_code = retail_price_jpy = None
    if request.model_id is not None:
        found = await listings_repository.find_model_for_price(db, request.model_id)
        if found is None:
            raise _invalid("model_id", "：ないモデルです")
        brand_name, model_code, retail_price_jpy = found

    # 1回の計算は 2 ミリ秒ほどなので、そのまま呼ぶ。
    # 型番・定価・商品名・色が null でもエラーにならず、必ず円（100 円単位、300 円以上）が返る（docs/07b 6.2）
    return _PRICE_PREDICTOR.predict(
        brand_name=brand_name,
        model_code=model_code,
        retail_price_jpy=retail_price_jpy,
        condition_rank=request.condition_rank,
        item_name=request.item_name,
        color=request.color,
    )


# ===== A-34・A-35 共通: 送られた値を確かめて、出品の行に入れる =====


async def _apply_fields(
    db: AsyncSession, listing: Listing, request: ListingCreateRequest | ListingUpdateRequest
) -> None:
    """送られた値を確かめ、listing に入れる。正しくなければ 400 VALIDATION_ERROR"""
    if request.purchase_year > datetime.now(JST).year:
        raise _invalid("purchase_year", "：今年より後の年は選べません")

    if request.model_id is not None:
        # モデルがある出品: 表記サイズはサイズ表から選ぶ。size_cm はサイズ表の値を写す（docs/04 listings）
        model = await listings_repository.find_model(db, request.model_id)
        if model is None:
            raise _invalid("model_id", "：ないモデルです")
        chart = await search_repository.find_size_chart(db, model)
        row = next((r for r in chart if r.size_label == request.size_label), None)
        if row is None:
            raise _invalid("size_label", "：このモデルのサイズ表にないサイズです")
        listing.model_id = model.id
        listing.size_cm = row.size_cm
        # 「その他」の項目は使わない（送られていても入れない）
        listing.other_brand_name = None
        listing.other_model_name = None
        listing.other_purpose_id = None
    else:
        # 「その他」の出品: 3つとも必須。cm に直せないので size_cm は null
        for field in ("other_brand_name", "other_model_name", "other_purpose_id"):
            if getattr(request, field) is None:
                raise _invalid(field, "：モデルを選ばないときは必須です")
        if await listings_repository.find_purpose(db, request.other_purpose_id) is None:
            raise _invalid("other_purpose_id", "：ない用途です")
        listing.model_id = None
        listing.size_cm = None
        listing.other_brand_name = request.other_brand_name
        listing.other_model_name = request.other_model_name
        listing.other_purpose_id = request.other_purpose_id

    listing.size_label = request.size_label
    listing.condition_rank = request.condition_rank
    listing.price = request.price
    listing.purchase_year = request.purchase_year
    listing.description = request.description
    listing.item_name = request.item_name
    listing.color = request.color


# ===== A-34 出品する =====


async def create_listing(db: AsyncSession, user: User, request: ListingCreateRequest) -> int:
    listing = Listing(seller_id=user.id, predicted_price=request.predicted_price, status="on_sale")
    await _apply_fields(db, listing, request)
    await listings_repository.add_listing(db, listing)
    await listings_repository.replace_images(
        db, listing.id, request.image_urls, request.size_tag_image_url
    )
    # 出品と写真を一緒に確定する（途中で失敗したら、どちらも保存されない）
    await db.commit()
    return listing.id


# ===== A-35・A-36 共通: 編集・削除してよい出品か =====


async def _find_my_on_sale_listing(db: AsyncSession, user: User, listing_id: int) -> Listing:
    """編集・削除してよい出品を返す（docs/05 3章 A-35）

    - ない・削除済み（deleted）→ 404 NOT_FOUND
    - 自分の出品でない → 403 FORBIDDEN
    - 売れた（sold）→ 409 LISTING_SOLD_OUT
    """
    listing = await listings_repository.find_listing_for_update(db, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError(404, "NOT_FOUND", "出品が見つかりません")
    if listing.seller_id != user.id:
        raise AppError(403, "FORBIDDEN", "自分の出品ではないため、変更できません")
    if listing.status == "sold":
        raise AppError(409, "LISTING_SOLD_OUT", "この商品はすでに売れたため、変更できません")
    return listing


# ===== A-35 出品を編集する =====


async def update_listing(
    db: AsyncSession, user: User, listing_id: int, request: ListingUpdateRequest
) -> ListingDetailResponse:
    listing = await _find_my_on_sale_listing(db, user, listing_id)
    # predicted_price は変えない（出品時に表示した予測価格を残すため。docs/05 3章 A-35）
    await _apply_fields(db, listing, request)
    await listings_repository.replace_images(
        db, listing.id, request.image_urls, request.size_tag_image_url
    )
    await db.commit()
    # 返す形は A-23 出品詳細と同じ（back 2.3 の関数を使う）
    return await search_service.get_listing(db, listing.id, user)


# ===== A-36 出品を削除する =====


async def delete_listing(db: AsyncSession, user: User, listing_id: int) -> None:
    listing = await _find_my_on_sale_listing(db, user, listing_id)
    # 行は消さず、status を deleted にする（取引の履歴などから出品の中身を見られるように）
    listing.status = "deleted"
    await db.commit()


# ===== A-37 新しいモデルを足す（docs/05 3章 A-37、docs/04 shoe_models） =====

# A-37 で足したモデルの用途: 7 街歩き（docs/04 shoe_models の下の説明）
TOWN_PURPOSE_ID = 7


async def create_model(db: AsyncSession, request: ModelCreateRequest) -> tuple[ShoeModel, bool]:
    """(モデル, 新しく足したか) を返す。

    - ないブランドなら 404 NOT_FOUND
    - 同じブランドに同じ名前（大文字・小文字は区別しない）のモデルがあれば、足さずにそのモデルを返す（200）
    - なければ「未確認」のモデルとして足す（201）
    """
    name = request.name.strip()
    model_code = request.model_code.strip() if request.model_code else None
    if not name:
        raise _invalid("name", "：空白だけの名前は登録できません")

    if await listings_repository.find_brand(db, request.brand_id) is None:
        raise AppError(404, "NOT_FOUND", "ブランドが見つかりません")

    same = await listings_repository.find_model_by_name(db, request.brand_id, name)
    if same is not None:
        return same, False

    model = await listings_repository.add_model(
        db,
        ShoeModel(
            brand_id=request.brand_id,
            name=name,
            model_code=model_code or None,
            # DB の初期値は true（初期データ用）なので、ここでは false をはっきり書く（docs/08 6-16）
            is_verified=False,
        ),
        purpose_id=TOWN_PURPOSE_ID,
    )
    await db.commit()
    return model, True

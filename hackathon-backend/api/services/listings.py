# 2.4 出品（A-31・A-33〜A-36）の処理の中身（docs/06 3章の services）
# アプリのルールはここに書く:
# - 写真は JPEG・PNG で 10MB まで
# - 予測価格は仮の計算（同じモデルの価格の中央値 × 状態の係数。docs/05 3章 A-33）
# - モデルがあるときは、表記サイズがそのモデルのサイズ表にあること。size_cm はサイズ表から写す
# - 「その他」のときは other_brand_name・other_model_name・other_purpose_id が必須
# - 編集・削除は、自分の出品で、出品中（on_sale）のときだけ

import math
import statistics
from datetime import datetime, timedelta, timezone

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.models import Listing, User
from api.repositories import listings as listings_repository
from api.repositories import search as search_repository
from api.schemas import (
    ListingCreateRequest,
    ListingDetailResponse,
    ListingUpdateRequest,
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


# ===== A-33 予測価格（最初の1周の仮の計算。機械学習のモデルができたら入れ替える） =====

# 出品がない・「その他」のときの基準の価格（円）。仮の値
DEFAULT_BASE_PRICE = 10000
# 状態の係数。仮の値
CONDITION_FACTORS = {"A": 1.2, "B": 1.0, "C": 0.8, "D": 0.6}
# 何円単位に丸めるか
PRICE_UNIT = 100

JST = timezone(timedelta(hours=9))


def _invalid(field: str, reason: str = "") -> AppError:
    """400 VALIDATION_ERROR。message に項目の名前を入れる（docs/05 1.7）"""
    return AppError(400, "VALIDATION_ERROR", f"入力が正しくありません（body.{field}）{reason}")


def _round_price(price: float) -> int:
    """100 円単位に四捨五入する（Python の round は 0.5 を偶数に寄せるので使わない）"""
    return math.floor(price / PRICE_UNIT + 0.5) * PRICE_UNIT


async def predict_price(db: AsyncSession, request: PricePredictionRequest) -> int:
    base_price: float = DEFAULT_BASE_PRICE
    if request.model_id is not None:
        if await listings_repository.find_model(db, request.model_id) is None:
            raise _invalid("model_id", "：ないモデルです")
        prices = await listings_repository.find_prices_of_model(db, request.model_id)
        if prices:
            # 中央値: 値を並べた真ん中。とても高い・安い出品が1つあっても引っぱられにくい
            base_price = statistics.median(prices)
    return _round_price(base_price * CONDITION_FACTORS[request.condition_rank])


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

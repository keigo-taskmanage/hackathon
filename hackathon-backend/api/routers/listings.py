# 2.4 出品（A-31・A-33〜A-36）の API の窓口（docs/05 2.4, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# どれもログインが「必要」（docs/05 2.4）。get_current_user は、未ログインなら 401 を返す

from fastapi import APIRouter, Depends, File, Response, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from api.database import get_db
from api.models import User
from api.schemas import (
    ImageUploadResponse,
    ListingCreateRequest,
    ListingCreateResponse,
    ListingDetailResponse,
    ListingUpdateRequest,
    PricePredictionRequest,
    PricePredictionResponse,
)
from api.services import listings as listings_service

router = APIRouter()


# multipart/form-data の file という名前で、1回に1枚（docs/05 2.8）。
# file がないときは 400 VALIDATION_ERROR（api/errors.py）
@router.post("/images", response_model=ImageUploadResponse, status_code=201)
async def upload_image(
    file: UploadFile = File(),
    user: User = Depends(get_current_user),
) -> ImageUploadResponse:
    """A-31 画像のアップロード。保存先は Cloud Storage"""
    url = await listings_service.upload_image(file)
    return ImageUploadResponse(url=url)


@router.post("/listings/price-prediction", response_model=PricePredictionResponse)
async def predict_price(
    request: PricePredictionRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PricePredictionResponse:
    """A-33 予測価格（最初の1周は仮の計算）"""
    predicted_price = await listings_service.predict_price(db, request)
    return PricePredictionResponse(predicted_price=predicted_price)


@router.post("/listings", response_model=ListingCreateResponse, status_code=201)
async def create_listing(
    request: ListingCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListingCreateResponse:
    """A-34 出品する"""
    listing_id = await listings_service.create_listing(db, user, request)
    return ListingCreateResponse(listing_id=listing_id)


@router.put("/listings/{listing_id}", response_model=ListingDetailResponse)
async def update_listing(
    listing_id: int,
    request: ListingUpdateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListingDetailResponse:
    """A-35 出品を編集する。返す形は A-23 出品詳細と同じ"""
    return await listings_service.update_listing(db, user, listing_id, request)


@router.delete("/listings/{listing_id}", status_code=204)
async def delete_listing(
    listing_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """A-36 出品を削除する（status を deleted にする）"""
    await listings_service.delete_listing(db, user, listing_id)
    return Response(status_code=204)

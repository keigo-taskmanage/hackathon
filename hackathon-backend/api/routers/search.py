# 2.3 検索・閲覧（A-21〜A-23）の API の窓口（docs/05 2.3, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# どれもログインは「任意」（docs/05 2.3）。get_optional_user は、ゲストなら None を返す
#
# 注意: FastAPI は上に書いた URL から順に調べる。/models/search を /models/{model_id} より
# 上に書かないと、"search" がモデルの ID として扱われてしまう（docs/05 2.8 の注意）

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_optional_user
from api.database import get_db
from api.models import User
from api.schemas import (
    ListingDetailResponse,
    ModelDetailResponse,
    ModelSearchParams,
    ModelSearchResponse,
)
from api.services import search as search_service

router = APIRouter()


# Query() を付けると、ModelSearchParams の各項目を URL の ? 以降から読む。
# 型に合わない値（page=abc、condition=E など）は 400 VALIDATION_ERROR（api/errors.py）
@router.get("/models/search", response_model=ModelSearchResponse)
async def search_models(
    params: Annotated[ModelSearchParams, Query()],
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> ModelSearchResponse:
    """A-21 モデルの検索"""
    return await search_service.search_models(db, params, user)


@router.get("/models/{model_id}", response_model=ModelDetailResponse)
async def get_model(
    model_id: int,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> ModelDetailResponse:
    """A-22 モデル詳細。ないモデルなら 404（services で判定）"""
    return await search_service.get_model(db, model_id, user)


@router.get("/listings/{listing_id}", response_model=ListingDetailResponse)
async def get_listing(
    listing_id: int,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> ListingDetailResponse:
    """A-23 出品詳細。ない出品なら 404（services で判定）"""
    return await search_service.get_listing(db, listing_id, user)

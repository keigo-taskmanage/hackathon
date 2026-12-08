# 2.2 マスタ（A-11〜A-14）の API の窓口（docs/05 2.2, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# ログインは不要（docs/05 2.2）。ページ分けせず、配列だけを返す（docs/05 1.4）

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_db
from api.schemas import BrandModelResponse, BrandResponse, ConditionRankResponse, PurposeResponse
from api.services import masters as masters_service

router = APIRouter()


@router.get("/brands", response_model=list[BrandResponse])
async def get_brands(db: AsyncSession = Depends(get_db)) -> list[BrandResponse]:
    """A-11 ブランドの一覧"""
    brands = await masters_service.get_brands(db)
    # DB の行（Brand）を、返す形（BrandResponse）に直す。id は brand_id になる
    return [BrandResponse.model_validate(brand) for brand in brands]


# docs/05 の URL は /brands/{id}/models。中の名前を brand_id にしても、URL の形は同じ
# 数字でない ID（例: /brands/abc/models）は FastAPI が 400 VALIDATION_ERROR にする
@router.get("/brands/{brand_id}/models", response_model=list[BrandModelResponse])
async def get_brand_models(
    brand_id: int, db: AsyncSession = Depends(get_db)
) -> list[BrandModelResponse]:
    """A-12 ブランドのモデルの一覧。ないブランドなら 404（services で判定）"""
    models = await masters_service.get_brand_models(db, brand_id)
    # purpose_ids は DB の行（ShoeModel）にないので、名前を指定して作る
    # is_wide・image_url は返さない（docs/05 3章の形にないため）
    return [
        BrandModelResponse(
            model_id=model.id,
            name=model.name,
            model_code=model.model_code,
            purpose_ids=purpose_ids,
        )
        for model, purpose_ids in models
    ]


@router.get("/purposes", response_model=list[PurposeResponse])
async def get_purposes(db: AsyncSession = Depends(get_db)) -> list[PurposeResponse]:
    """A-13 用途の一覧"""
    purposes = await masters_service.get_purposes(db)
    # DB の行（Purpose）を、返す形（PurposeResponse）に直す。id は purpose_id になる
    return [PurposeResponse.model_validate(purpose) for purpose in purposes]


@router.get("/condition-ranks", response_model=list[ConditionRankResponse])
async def get_condition_ranks(db: AsyncSession = Depends(get_db)) -> list[ConditionRankResponse]:
    """A-14 状態ランクの一覧"""
    condition_ranks = await masters_service.get_condition_ranks(db)
    # rank は condition_rank になる。sort_order は返さない（docs/05 3章の形にないため）
    return [ConditionRankResponse.model_validate(rank) for rank in condition_ranks]

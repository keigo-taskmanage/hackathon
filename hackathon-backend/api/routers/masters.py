# 2.2 マスタ（A-11〜A-14）の API の窓口（docs/05 2.2, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# ログインは不要（docs/05 2.2）。ページ分けせず、配列だけを返す（docs/05 1.4）
#
# A-11（/brands）・A-12（/brands/{id}/models）は、brands・shoe_models のテーブルができてから足す

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_db
from api.schemas import ConditionRankResponse, PurposeResponse
from api.services import masters as masters_service

router = APIRouter()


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

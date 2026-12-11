# 2.7 機械学習（教師なし）A-61 おすすめ の API の窓口（docs/05 2.7, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# ログインは「必要」（docs/05 2.7）。get_current_user は、未ログインなら 401 を返す

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from api.database import get_db
from api.models import User
from api.schemas import RecommendationResponse
from api.services import recommendations as recommendations_service

router = APIRouter()


@router.get("/recommendations", response_model=RecommendationResponse)
async def get_recommendations(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RecommendationResponse:
    """A-61 あなたへのおすすめ。グループがないときは空の結果（エラーにしない）"""
    return await recommendations_service.get_recommendations(db, user)

# 2.4b AI の読み取り・判定（A-32・A-38）の API の窓口（docs/05 2.4b, 2.8, 3章）
# URL は /listings/... だが、2.4 出品（listings.py）とは別のファイル・別のチャット（back 2.4b）が作る
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# どれもログインが「必要」。get_current_user は、未ログインなら 401 を返す

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from api.database import get_db
from api.models import User
from api.schemas import (
    ConditionPredictionRequest,
    ConditionPredictionResponse,
    TagRecognitionRequest,
    TagRecognitionResponse,
)
from api.services import ai as ai_service

router = APIRouter()


@router.post("/listings/tag-recognition", response_model=TagRecognitionResponse)
async def recognize_size_tag(
    request: TagRecognitionRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TagRecognitionResponse:
    """A-32 サイズタグの写真からブランド・モデル・色・サイズを読み取る（OpenAI）"""
    return await ai_service.recognize_size_tag(db, request.image_url)


@router.post("/listings/condition-prediction", response_model=ConditionPredictionResponse)
async def predict_condition(
    request: ConditionPredictionRequest,
    user: User = Depends(get_current_user),
) -> ConditionPredictionResponse:
    """A-38 履き口の写真から状態（A〜D）を判定する（OpenAI）"""
    return await ai_service.predict_condition(request.image_url)

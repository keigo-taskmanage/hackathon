# 2.1 会員・足の情報（A-01〜A-07）の API の窓口（docs/05 2.1, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# どれもログインが「必要」（docs/05 2.1）

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user, get_firebase_claims
from api.database import get_db
from api.models import User
from api.schemas import UserCreateRequest, UserResponse
from api.services import users as users_service

router = APIRouter()


# A-01 は、まだ users にいない人が呼ぶ。get_current_user だと 403 になるので、
# トークンの確認だけをする get_firebase_claims を使う（docs/05 1.8）
@router.post("/users", response_model=UserResponse, status_code=201)
async def create_user(
    body: UserCreateRequest,
    claims: dict[str, Any] = Depends(get_firebase_claims),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """A-01 会員登録（ニックネームの登録）"""
    user = await users_service.create_user(db, claims, body.nickname)
    return UserResponse.model_validate(user)


@router.get("/users/me", response_model=UserResponse)
async def get_me(user: User = Depends(get_current_user)) -> UserResponse:
    """A-02 自分の会員情報。get_current_user が会員を探してくれるので、DB を読み直さない"""
    return UserResponse.model_validate(user)

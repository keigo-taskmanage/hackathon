# 2.1 会員・足の情報（A-01〜A-07）の API の窓口（docs/05 2.1, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# どれもログインが「必要」（docs/05 2.1）

from typing import Any

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user, get_firebase_claims
from api.database import get_db
from api.models import ReferenceShoe, User
from api.schemas import (
    FootProfileRequest,
    FootProfileResponse,
    ReferenceShoeCreateRequest,
    ReferenceShoeResponse,
    UserCreateRequest,
    UserResponse,
)
from api.services import users as users_service

router = APIRouter()


# ===== 会員（A-01, A-02） =====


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


# ===== 足の情報（A-03, A-04） =====


@router.get("/users/me/foot-profile", response_model=FootProfileResponse)
async def get_foot_profile(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> FootProfileResponse:
    """A-03 足の情報。未登録でも 404 にせず、200 で両方 null を返す（docs/05 3章）"""
    profile = await users_service.get_foot_profile(db, user)
    if profile is None:
        return FootProfileResponse(foot_length=None, foot_width=None)
    return FootProfileResponse.model_validate(profile)


@router.put("/users/me/foot-profile", response_model=FootProfileResponse)
async def save_foot_profile(
    body: FootProfileRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FootProfileResponse:
    """A-04 足の情報を登録・更新"""
    profile = await users_service.save_foot_profile(db, user, body.foot_length, body.foot_width)
    return FootProfileResponse.model_validate(profile)


# ===== 普段の靴（A-05〜A-07） =====


def _to_reference_shoe_response(
    shoe: ReferenceShoe, brand_name: str, model_name: str | None
) -> ReferenceShoeResponse:
    """DB の行（ReferenceShoe）とブランド名・モデル名を、返す形に直す。id は reference_shoe_id になる"""
    return ReferenceShoeResponse(
        reference_shoe_id=shoe.id,
        brand_id=shoe.brand_id,
        brand_name=brand_name,
        model_id=shoe.model_id,
        model_name=model_name,
        size_label=shoe.size_label,
    )


@router.get("/users/me/reference-shoes", response_model=list[ReferenceShoeResponse])
async def get_reference_shoes(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[ReferenceShoeResponse]:
    """A-05 普段の靴の一覧。ページ分けせず配列で返す（docs/05 1.4）"""
    shoes = await users_service.get_reference_shoes(db, user)
    return [
        _to_reference_shoe_response(shoe, brand_name, model_name)
        for shoe, brand_name, model_name in shoes
    ]


@router.post("/users/me/reference-shoes", response_model=ReferenceShoeResponse, status_code=201)
async def create_reference_shoe(
    body: ReferenceShoeCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ReferenceShoeResponse:
    """A-06 普段の靴を追加"""
    shoe, brand_name, model_name = await users_service.create_reference_shoe(
        db, user, body.brand_id, body.model_id, body.size_label
    )
    return _to_reference_shoe_response(shoe, brand_name, model_name)


# docs/05 の URL は /users/me/reference-shoes/{id}。中の名前を変えても URL の形は同じ
@router.delete("/users/me/reference-shoes/{reference_shoe_id}", status_code=204)
async def delete_reference_shoe(
    reference_shoe_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """A-07 普段の靴を削除。成功したら中身なしの 204"""
    await users_service.delete_reference_shoe(db, user, reference_shoe_id)
    return Response(status_code=204)

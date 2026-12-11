# 2.6 マイページ（A-51, A-52）の API の窓口（docs/05 2.6, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# どちらもログインが「必要」（docs/05 2.6）。get_current_user は、未ログインなら 401 を返す

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from api.database import get_db
from api.models import User
from api.schemas import MyListingsParams, MyListingsResponse, MyOrdersParams, MyOrdersResponse
from api.services import mypage as mypage_service

router = APIRouter()


# Query() を付けると、〇〇Params の各項目を URL の ? 以降から読む（例: ?status=on_sale&page=1）
@router.get("/users/me/listings", response_model=MyListingsResponse)
async def get_my_listings(
    params: Annotated[MyListingsParams, Query()],
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MyListingsResponse:
    """A-51 自分の出品の一覧（新しい順）"""
    return await mypage_service.get_my_listings(db, user, params)


@router.get("/users/me/orders", response_model=MyOrdersResponse)
async def get_my_orders(
    params: Annotated[MyOrdersParams, Query()],
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MyOrdersResponse:
    """A-52 自分が購入した取引の一覧（purchased_at の新しい順）"""
    return await mypage_service.get_my_orders(db, user, params)

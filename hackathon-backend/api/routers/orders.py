# 2.5 購入・取引（A-41〜A-45）の API の窓口（docs/05 2.5, 2.8, 3章）
# URL の先頭の /api/v1 は main.py でまとめて付けるので、ここには書かない（docs/05 1.8）
# どれもログインが「必要」（docs/05 2.5）。get_current_user は、未ログインなら 401 を返す

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from api.database import get_db
from api.models import User
from api.schemas import (
    FitReportCreateRequest,
    FitReportResponse,
    OrderDetailResponse,
    PurchaseResponse,
)
from api.services import orders as orders_service

router = APIRouter()


@router.post("/listings/{listing_id}/purchase", response_model=PurchaseResponse, status_code=201)
async def purchase_listing(
    listing_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PurchaseResponse:
    """A-41 購入する（リクエストの本文なし）"""
    return await orders_service.purchase_listing(db, user, listing_id)


@router.get("/orders/{order_id}", response_model=OrderDetailResponse)
async def get_order(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderDetailResponse:
    """A-42 取引の詳細"""
    return await orders_service.get_order(db, user, order_id)


@router.post("/orders/{order_id}/ship", response_model=OrderDetailResponse)
async def ship_order(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderDetailResponse:
    """A-43 発送した（売り手だけ。リクエストの本文なし）"""
    return await orders_service.ship_order(db, user, order_id)


@router.post("/orders/{order_id}/deliver", response_model=OrderDetailResponse)
async def deliver_order(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderDetailResponse:
    """A-44 受け取った（買い手だけ。リクエストの本文なし）"""
    return await orders_service.deliver_order(db, user, order_id)


@router.post("/orders/{order_id}/fit-report", response_model=FitReportResponse, status_code=201)
async def create_fit_report(
    order_id: int,
    request: FitReportCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FitReportResponse:
    """A-45 フィット報告（買い手だけ・到着後に1回）"""
    return await orders_service.create_fit_report(db, user, order_id, request)

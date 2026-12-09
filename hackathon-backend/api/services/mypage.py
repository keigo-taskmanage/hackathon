# 2.6 マイページ（A-51, A-52）の処理の中身（docs/06 3章の services）
# アプリのルール:
# - A-51: status の指定がなければ、出品中（on_sale）と売れた（sold）の両方。削除した（deleted）は返さない
# - A-51: 売れていなければ order_id・order_status は null
# - 「その他」の出品は、モデルがないので売り手が入力したブランド名・モデル名を使う（2.5 と同じ）

from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Listing, User
from api.repositories import mypage as mypage_repository
from api.repositories import search as search_repository
from api.schemas import (
    MyListingItem,
    MyListingsParams,
    MyListingsResponse,
    MyOrderItem,
    MyOrdersParams,
    MyOrdersResponse,
)

# status の指定がないときに返す出品の状態
DEFAULT_LISTING_STATUSES = ["on_sale", "sold"]


def _names(listing: Listing, brand_name: str | None, model_name: str | None) -> tuple[str, str]:
    """ブランド名・モデル名。「その他」の出品（モデルなし）は入力された名前を使う"""
    if listing.model_id is None:
        brand_name = listing.other_brand_name
        model_name = listing.other_model_name
    return brand_name or "", model_name or ""


def _offset(page: int, per_page: int) -> int:
    """何件目から取るか（page は 1 から数える）"""
    return (page - 1) * per_page


# ===== A-51 自分の出品の一覧 =====


async def get_my_listings(
    db: AsyncSession, user: User, params: MyListingsParams
) -> MyListingsResponse:
    statuses = [params.status] if params.status else DEFAULT_LISTING_STATUSES
    total, rows = await mypage_repository.find_my_listings(
        db, user.id, statuses, _offset(params.page, params.per_page), params.per_page
    )
    thumbnails = await search_repository.find_thumbnails(
        db, [listing.id for listing, _, _, _ in rows]
    )

    items = []
    for listing, order, brand_name, model_name in rows:
        brand_name, model_name = _names(listing, brand_name, model_name)
        items.append(
            MyListingItem(
                listing_id=listing.id,
                brand_name=brand_name,
                model_name=model_name,
                size_label=listing.size_label,
                price=listing.price,  # 出品価格
                thumbnail_url=thumbnails.get(listing.id),
                status=listing.status,
                order_id=order.id if order else None,
                order_status=order.status if order else None,
            )
        )
    return MyListingsResponse(total=total, items=items)


# ===== A-52 自分が購入した取引の一覧 =====


async def get_my_orders(db: AsyncSession, user: User, params: MyOrdersParams) -> MyOrdersResponse:
    total, rows = await mypage_repository.find_my_orders(
        db, user.id, _offset(params.page, params.per_page), params.per_page
    )
    thumbnails = await search_repository.find_thumbnails(
        db, [listing.id for _, listing, _, _ in rows]
    )

    items = []
    for order, listing, brand_name, model_name in rows:
        brand_name, model_name = _names(listing, brand_name, model_name)
        items.append(
            MyOrderItem(
                order_id=order.id,
                brand_name=brand_name,
                model_name=model_name,
                size_label=listing.size_label,
                price=order.price,  # 売れた価格（後で出品価格が変わっても残る）
                thumbnail_url=thumbnails.get(listing.id),
                order_status=order.status,
                purchased_at=order.purchased_at,
            )
        )
    return MyOrdersResponse(total=total, items=items)

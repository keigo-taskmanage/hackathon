# 2.6 マイページ（A-51, A-52）の DB の読み書き（docs/06 3章の repositories）
# ここでは読むだけ。どの状態を返すか・ページの計算などは services で決める

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Brand, Listing, Order, ShoeModel

# 1行分: (出品, 取引 or None, ブランド名 or None, モデル名 or None)
# ブランド名・モデル名は「その他」の出品なら None（other_brand_name などを使う）
ListingRow = tuple[Listing, Order | None, str | None, str | None]
OrderRow = tuple[Order, Listing, str | None, str | None]


async def find_my_listings(
    db: AsyncSession, seller_id: int, statuses: list[str], offset: int, limit: int
) -> tuple[int, list[ListingRow]]:
    """自分の出品の一覧（新しい順）と全件数。売れていない出品は取引が None"""
    where = (Listing.seller_id == seller_id, Listing.status.in_(statuses))

    total = await db.scalar(select(func.count()).select_from(Listing).where(*where))

    result = await db.execute(
        select(Listing, Order, Brand.name, ShoeModel.name)
        # outerjoin: 取引やモデルがなくても出品の行は残す（なければ None になる）
        .outerjoin(Order, Order.listing_id == Listing.id)
        .outerjoin(ShoeModel, ShoeModel.id == Listing.model_id)
        .outerjoin(Brand, Brand.id == ShoeModel.brand_id)
        .where(*where)
        # 同じ時刻の出品があっても順番が毎回変わらないように、id でも並べる
        .order_by(Listing.created_at.desc(), Listing.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return total or 0, [tuple(row) for row in result.all()]


async def find_my_orders(
    db: AsyncSession, buyer_id: int, offset: int, limit: int
) -> tuple[int, list[OrderRow]]:
    """自分が購入した取引の一覧（purchased_at の新しい順）と全件数"""
    where = Order.buyer_id == buyer_id

    total = await db.scalar(select(func.count()).select_from(Order).where(where))

    result = await db.execute(
        select(Order, Listing, Brand.name, ShoeModel.name)
        .join(Listing, Listing.id == Order.listing_id)
        .outerjoin(ShoeModel, ShoeModel.id == Listing.model_id)
        .outerjoin(Brand, Brand.id == ShoeModel.brand_id)
        .where(where)
        .order_by(Order.purchased_at.desc(), Order.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return total or 0, [tuple(row) for row in result.all()]

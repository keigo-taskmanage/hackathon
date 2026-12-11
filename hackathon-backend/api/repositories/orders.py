# 2.5 購入・取引（A-41〜A-45）の DB の読み書き（docs/06 3章の repositories）
# ここでは読み書きするだけ。アプリのルール（自分の出品か・順番が合っているか など）は services に書く
# DB の保存の確定（commit）・取り消し（rollback）は services で行う

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Brand, FitReport, Listing, Order, ShoeModel


async def find_order_for_update(db: AsyncSession, order_id: int) -> Order | None:
    """取引を1件。なければ None

    with_for_update: この行に「書き込み中」の印（ロック）を付ける。
    発送や受け取りのボタンが同時に押されても、片方が終わるまでもう片方は待つ
    """
    result = await db.execute(select(Order).where(Order.id == order_id).with_for_update())
    return result.scalar_one_or_none()


async def find_order(db: AsyncSession, order_id: int) -> Order | None:
    return await db.get(Order, order_id)


async def add_order(db: AsyncSession, order: Order) -> Order:
    db.add(order)
    # flush: DB に送って id を決めてもらう。listing_id が UNIQUE なので、
    # 同じ出品の2件目はここで IntegrityError になる（二重購入を DB が断る）
    await db.flush()
    return order


async def find_listing_with_names(
    db: AsyncSession, listing_id: int
) -> tuple[Listing, str | None, str | None]:
    """出品と、そのモデルのブランド名・モデル名（「その他」の出品なら両方 None）"""
    result = await db.execute(
        select(Listing, Brand.name, ShoeModel.name)
        .outerjoin(ShoeModel, ShoeModel.id == Listing.model_id)
        .outerjoin(Brand, Brand.id == ShoeModel.brand_id)
        .where(Listing.id == listing_id)
    )
    listing, brand_name, model_name = result.one()
    return listing, brand_name, model_name


async def find_fit_report(db: AsyncSession, order_id: int) -> FitReport | None:
    result = await db.execute(select(FitReport).where(FitReport.order_id == order_id))
    return result.scalar_one_or_none()


async def add_fit_report(db: AsyncSession, report: FitReport) -> FitReport:
    db.add(report)
    # order_id が UNIQUE なので、同時に2回送られたら2件目はここで IntegrityError になる
    await db.flush()
    return report

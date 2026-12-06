# 2.2 マスタ（A-11〜A-14）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB から行を取ってくるだけ。アプリのルールは services に、API の形は routers に書く

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Brand, ConditionRank, Purpose, ShoeModel


async def find_brands(db: AsyncSession) -> list[Brand]:
    """ブランドを全部取る。名前の順（選択肢で探しやすいように）"""
    result = await db.execute(select(Brand).order_by(Brand.name))
    return list(result.scalars().all())


async def find_brand(db: AsyncSession, brand_id: int) -> Brand | None:
    """ブランドを1つ取る。なければ None"""
    # db.get は「主キー（id）で1行取る」ための近道
    return await db.get(Brand, brand_id)


async def find_models_by_brand(db: AsyncSession, brand_id: int) -> list[ShoeModel]:
    """そのブランドのモデルを全部取る。名前の順（同じ名前なら id の順）"""
    result = await db.execute(
        select(ShoeModel)
        .where(ShoeModel.brand_id == brand_id)
        .order_by(ShoeModel.name, ShoeModel.id)
    )
    return list(result.scalars().all())


async def find_purposes(db: AsyncSession) -> list[Purpose]:
    """用途を全部取る。id の順（1 ビンディング 〜 6 キャンプ。docs/04 の初期データの順）"""
    result = await db.execute(select(Purpose).order_by(Purpose.id))
    return list(result.scalars().all())


async def find_condition_ranks(db: AsyncSession) -> list[ConditionRank]:
    """状態ランクを全部取る。sort_order の順（A → D。docs/04 condition_ranks）"""
    result = await db.execute(select(ConditionRank).order_by(ConditionRank.sort_order))
    return list(result.scalars().all())

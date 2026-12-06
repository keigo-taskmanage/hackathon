# 2.2 マスタ（A-11〜A-14）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB から行を取ってくるだけ。アプリのルールは services に、API の形は routers に書く

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import ConditionRank, Purpose


async def find_purposes(db: AsyncSession) -> list[Purpose]:
    """用途を全部取る。id の順（1 ビンディング 〜 6 キャンプ。docs/04 の初期データの順）"""
    result = await db.execute(select(Purpose).order_by(Purpose.id))
    return list(result.scalars().all())


async def find_condition_ranks(db: AsyncSession) -> list[ConditionRank]:
    """状態ランクを全部取る。sort_order の順（A → D。docs/04 condition_ranks）"""
    result = await db.execute(select(ConditionRank).order_by(ConditionRank.sort_order))
    return list(result.scalars().all())

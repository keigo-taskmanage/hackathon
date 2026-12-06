# 2.2 マスタ（A-11〜A-14）の処理の中身（docs/06 3章の services）
# マスタは「全部取って返すだけ」で、守るべきルールがないので、repositories をそのまま呼ぶ。
# それでもこの層を通すのは、ほかの API と同じ「routers → services → repositories」の流れにそろえるため。
# あとでルールが増えたら（例: 出品のあるブランドだけ返す）、ここに書く

from sqlalchemy.ext.asyncio import AsyncSession

from api.models import ConditionRank, Purpose
from api.repositories import masters as masters_repository


async def get_purposes(db: AsyncSession) -> list[Purpose]:
    """A-13 用途の一覧"""
    return await masters_repository.find_purposes(db)


async def get_condition_ranks(db: AsyncSession) -> list[ConditionRank]:
    """A-14 状態ランクの一覧"""
    return await masters_repository.find_condition_ranks(db)

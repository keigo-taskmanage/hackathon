# 2.2 マスタ（A-11〜A-14）の処理の中身（docs/06 3章の services）
# マスタはほとんど「全部取って返すだけ」なので、repositories をそのまま呼ぶものが多い。
# それでもこの層を通すのは、ほかの API と同じ「routers → services → repositories」の流れにそろえるため。
# ルールがあるもの（A-12 の「ないブランドなら 404」）は、ここに書く

from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.models import Brand, ConditionRank, Purpose, ShoeModel
from api.repositories import masters as masters_repository


async def get_brands(db: AsyncSession) -> list[Brand]:
    """A-11 ブランドの一覧"""
    return await masters_repository.find_brands(db)


async def get_brand_models(
    db: AsyncSession, brand_id: int
) -> list[tuple[ShoeModel, list[int]]]:
    """A-12 ブランドのモデルの一覧。（モデル, 用途の ID の一覧）の組で返す

    - ないブランドの ID なら 404 NOT_FOUND
    - ブランドはあるがモデルが0件なら、空の配列（docs/05 2.2）
    モデルを探すだけだと、どちらも「0件」になって見分けがつかないので、先にブランドがあるかを確かめる
    """
    brand = await masters_repository.find_brand(db, brand_id)
    if brand is None:
        raise AppError(404, "NOT_FOUND", "ブランドが見つかりません")

    models = await masters_repository.find_models_by_brand(db, brand_id)
    # 用途は model_purposes にあるので、モデルの ID でまとめて取り、モデルごとに付ける
    purpose_ids = await masters_repository.find_purpose_ids_by_models(
        db, [model.id for model in models]
    )
    # 用途がまだ結ばれていないモデルは、空の配列にする
    return [(model, purpose_ids.get(model.id, [])) for model in models]


async def get_purposes(db: AsyncSession) -> list[Purpose]:
    """A-13 用途の一覧"""
    return await masters_repository.find_purposes(db)


async def get_condition_ranks(db: AsyncSession) -> list[ConditionRank]:
    """A-14 状態ランクの一覧"""
    return await masters_repository.find_condition_ranks(db)

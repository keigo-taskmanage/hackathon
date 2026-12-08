# 2.2 マスタ（A-11〜A-14）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB から行を取ってくるだけ。アプリのルールは services に、API の形は routers に書く

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Brand, ConditionRank, ModelPurpose, Purpose, ShoeModel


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


async def find_purpose_ids_by_models(
    db: AsyncSession, model_ids: list[int]
) -> dict[int, list[int]]:
    """モデルごとの用途の ID を、model_purposes からまとめて取る

    返す形: {モデルの ID: [用途の ID, ...]}（用途の ID は小さい順）。例: {1: [2, 6], 3: [2]}
    モデル1つずつに DB へ聞くと、モデルの数だけ往復が増えるので、1回でまとめて取る
    """
    if not model_ids:
        return {}
    result = await db.execute(
        select(ModelPurpose.model_id, ModelPurpose.purpose_id)
        .where(ModelPurpose.model_id.in_(model_ids))
        .order_by(ModelPurpose.model_id, ModelPurpose.purpose_id)
    )
    purpose_ids: dict[int, list[int]] = {}
    for model_id, purpose_id in result.all():
        purpose_ids.setdefault(model_id, []).append(purpose_id)
    return purpose_ids


async def find_purposes(db: AsyncSession) -> list[Purpose]:
    """用途を全部取る。id の順（1 ビンディング 〜 6 キャンプ。docs/04 の初期データの順）"""
    result = await db.execute(select(Purpose).order_by(Purpose.id))
    return list(result.scalars().all())


async def find_condition_ranks(db: AsyncSession) -> list[ConditionRank]:
    """状態ランクを全部取る。sort_order の順（A → D。docs/04 condition_ranks）"""
    result = await db.execute(select(ConditionRank).order_by(ConditionRank.sort_order))
    return list(result.scalars().all())

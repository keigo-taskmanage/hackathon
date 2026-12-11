# 2.7 機械学習（教師なし）A-61 おすすめ の DB の読み書き（docs/06 3章の repositories）
# ここでは DB から行を取ってくるだけ。どのグループにするか・何件返すかは services に書く
#
# 「合うサイズ」の判定は A-21 と同じにするため、back 2.3 の _listing_fits を使う（コピーしない）

from sqlalchemy import false, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import (
    Brand,
    Listing,
    ModelCluster,
    ModelClusterWeight,
    ReferenceShoe,
    ShoeModel,
)
from api.repositories.search import _listing_fits

ON_SALE = "on_sale"


async def find_reference_model_ids(db: AsyncSession, user_id: int) -> list[int]:
    """その会員の普段の靴のモデルの ID。「一覧にない」（model_id が NULL）の靴は入らない"""
    result = await db.execute(
        select(ReferenceShoe.model_id)
        .where(ReferenceShoe.user_id == user_id, ReferenceShoe.model_id.is_not(None))
        .order_by(ReferenceShoe.id)
    )
    return list(result.scalars().all())


async def find_top_cluster(db: AsyncSession, model_ids: list[int]) -> ModelCluster | None:
    """モデルたちの中で weight がいちばん大きいグループ（docs/04 model_cluster_weights）

    同じ weight なら、グループの番号が小さいほう。どのグループにも重みがなければ None
    """
    if not model_ids:
        return None
    result = await db.execute(
        select(ModelCluster)
        .join(ModelClusterWeight, ModelClusterWeight.cluster_id == ModelCluster.id)
        .where(ModelClusterWeight.model_id.in_(model_ids))
        .order_by(ModelClusterWeight.weight.desc(), ModelCluster.id)
        .limit(1)
    )
    return result.scalars().first()


async def find_cluster_listings(
    db: AsyncSession,
    *,
    cluster_id: int,
    exclude_model_ids: list[int],
    exclude_seller_id: int,
    foot_length: float | None,
    limit: int,
) -> list[tuple[Listing, ShoeModel, str, bool]]:
    """グループで重みのあるモデルの、出品中の出品

    返す形: [(出品, モデル, ブランド名, 合うサイズか), ...]
    - 自分の出品・普段の靴と同じモデルは入れない
    - 並び順: 合うサイズのものが先 → モデルの weight の大きい順 → 新しい順（docs/05 3章 A-61）
    - foot_length が None（足の情報がない）なら、合うサイズは全部 false
    """
    is_my_fit = _listing_fits(foot_length) if foot_length is not None else false()
    is_my_fit = is_my_fit.label("is_my_fit")

    query = (
        select(Listing, ShoeModel, Brand.name, is_my_fit)
        .join(ShoeModel, ShoeModel.id == Listing.model_id)
        .join(Brand, Brand.id == ShoeModel.brand_id)
        .join(ModelClusterWeight, ModelClusterWeight.model_id == ShoeModel.id)
        .where(
            ModelClusterWeight.cluster_id == cluster_id,
            ModelClusterWeight.weight > 0,
            Listing.status == ON_SALE,
            Listing.seller_id != exclude_seller_id,
        )
    )
    if exclude_model_ids:
        query = query.where(ShoeModel.id.not_in(exclude_model_ids))
    query = query.order_by(
        is_my_fit.desc(),
        ModelClusterWeight.weight.desc(),
        Listing.created_at.desc(),
        Listing.id.desc(),
    ).limit(limit)

    result = await db.execute(query)
    return [
        (listing, model, brand_name, bool(fit))
        for listing, model, brand_name, fit in result.all()
    ]

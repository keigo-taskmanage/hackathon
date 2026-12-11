# 2.7 機械学習（教師なし）A-61 おすすめ の処理の中身（docs/06 3章の services）
# アプリのルール（docs/05 3章 A-61、docs/04 model_cluster_weights）:
# - 会員のグループ = 普段の靴のモデルで weight がいちばん大きいグループ。保存せず毎回計算する
# - 普段の靴のモデルがない・グループがないときは、空の結果を返す（エラーにしない）
# - 出品は最大 12 件。ページ分けしない

from sqlalchemy.ext.asyncio import AsyncSession

from api.models import User
from api.repositories import recommendations as recommendations_repository
from api.repositories import search as search_repository
from api.schemas import RecommendationItem, RecommendationResponse
from api.services import users as users_service

RECOMMENDATIONS_LIMIT = 12


async def get_recommendations(db: AsyncSession, user: User) -> RecommendationResponse:
    model_ids = await recommendations_repository.find_reference_model_ids(db, user.id)
    cluster = await recommendations_repository.find_top_cluster(db, model_ids)
    if cluster is None:
        return RecommendationResponse(cluster_id=None, cluster_name=None, items=[])

    # 足の情報がなければ、合うサイズは全部 false（docs/05 3章 A-61）
    profile = await users_service.get_foot_profile(db, user)
    foot_length = profile.foot_length if profile else None

    rows = await recommendations_repository.find_cluster_listings(
        db,
        cluster_id=cluster.id,
        exclude_model_ids=model_ids,
        exclude_seller_id=user.id,
        foot_length=foot_length,
        limit=RECOMMENDATIONS_LIMIT,
    )
    # サムネイルの選び方は A-21〜A-23 と同じ（back 2.3 の関数を使う）
    thumbnails = await search_repository.find_thumbnails(db, [listing.id for listing, *_ in rows])

    return RecommendationResponse(
        cluster_id=cluster.id,
        cluster_name=cluster.name,
        items=[
            RecommendationItem(
                listing_id=listing.id,
                model_id=model.id,
                brand_name=brand_name,
                model_name=model.name,
                size_label=listing.size_label,
                condition_rank=listing.condition_rank,
                price=listing.price,
                thumbnail_url=thumbnails.get(listing.id),
                is_my_fit=is_my_fit,
            )
            for listing, model, brand_name, is_my_fit in rows
        ],
    )

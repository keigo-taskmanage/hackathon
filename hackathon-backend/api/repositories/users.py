# 2.1 会員・足の情報（A-01〜A-07）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB の行を探す・足す・消すだけ。アプリのルールは services に、API の形は routers に書く
# 保存の確定（commit）は services で行う

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Brand, FootProfile, ReferenceShoe, ShoeModel, SizeChart, User

# ===== 会員（A-01, A-02） =====


async def find_user_by_firebase_uid(db: AsyncSession, firebase_uid: str) -> User | None:
    """Firebase の会員 ID で会員を1人探す。いなければ None"""
    result = await db.execute(select(User).where(User.firebase_uid == firebase_uid))
    return result.scalar_one_or_none()


async def add_user(db: AsyncSession, firebase_uid: str, email: str, nickname: str) -> User:
    """会員を1人足す"""
    user = User(firebase_uid=firebase_uid, email=email, nickname=nickname)
    db.add(user)
    # flush: DB に送って、id を決めてもらう。まだ確定（commit）はしない
    await db.flush()
    return user


# ===== 足の情報（A-03, A-04） =====


async def find_foot_profile(db: AsyncSession, user_id: int) -> FootProfile | None:
    """その会員の足の情報。未登録なら None。1人1件なので、user_id が主キー"""
    return await db.get(FootProfile, user_id)


async def add_foot_profile(
    db: AsyncSession, user_id: int, foot_length: float, foot_width: str
) -> FootProfile:
    """足の情報を1件足す"""
    profile = FootProfile(user_id=user_id, foot_length=foot_length, foot_width=foot_width)
    db.add(profile)
    await db.flush()
    return profile


# ===== 普段の靴（A-05〜A-07） =====


async def find_reference_shoes(
    db: AsyncSession, user_id: int
) -> list[tuple[ReferenceShoe, str, str | None]]:
    """その会員の普段の靴を、ブランド名・モデル名と一緒に全部取る。足した順

    モデルは「一覧にない」（model_id が None）こともあるので、外部結合（outerjoin）にする。
    そのときのモデル名は None
    """
    result = await db.execute(
        select(ReferenceShoe, Brand.name, ShoeModel.name)
        .join(Brand, ReferenceShoe.brand_id == Brand.id)
        .outerjoin(ShoeModel, ReferenceShoe.model_id == ShoeModel.id)
        .where(ReferenceShoe.user_id == user_id)
        .order_by(ReferenceShoe.id)
    )
    return [(shoe, brand_name, model_name) for shoe, brand_name, model_name in result.all()]


async def find_reference_shoe(db: AsyncSession, reference_shoe_id: int) -> ReferenceShoe | None:
    """普段の靴を1つ取る。なければ None"""
    return await db.get(ReferenceShoe, reference_shoe_id)


async def find_shoe_model(db: AsyncSession, model_id: int) -> ShoeModel | None:
    """靴のモデルを1つ取る。なければ None"""
    return await db.get(ShoeModel, model_id)


async def find_size_cm(
    db: AsyncSession, brand_id: int, model_id: int | None, size_label: str
) -> float | None:
    """表記サイズの cm をサイズ表から探す。なければ None（docs/04 reference_shoes）

    model_id があり、そのモデル独自の表にそのサイズがあればそれを使う。
    なければブランド共通の表（model_id が None の行）を見る
    """
    if model_id is not None:
        result = await db.execute(
            select(SizeChart.size_cm)
            .where(
                SizeChart.brand_id == brand_id,
                SizeChart.model_id == model_id,
                SizeChart.size_label == size_label,
            )
            .limit(1)
        )
        size_cm = result.scalar_one_or_none()
        if size_cm is not None:
            return size_cm

    result = await db.execute(
        select(SizeChart.size_cm)
        .where(
            SizeChart.brand_id == brand_id,
            SizeChart.model_id.is_(None),
            SizeChart.size_label == size_label,
        )
        .limit(1)
    )
    return result.scalar_one_or_none()


async def add_reference_shoe(
    db: AsyncSession,
    user_id: int,
    brand_id: int,
    model_id: int | None,
    size_label: str,
    size_cm: float | None,
) -> ReferenceShoe:
    """普段の靴を1足足す"""
    shoe = ReferenceShoe(
        user_id=user_id,
        brand_id=brand_id,
        model_id=model_id,
        size_label=size_label,
        size_cm=size_cm,
    )
    db.add(shoe)
    await db.flush()
    return shoe


async def delete_reference_shoe(db: AsyncSession, shoe: ReferenceShoe) -> None:
    """普段の靴を1足消す"""
    await db.delete(shoe)
    await db.flush()

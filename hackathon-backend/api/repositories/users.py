# 2.1 会員・足の情報（A-01〜A-07）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB の行を探す・足す・消すだけ。アプリのルールは services に、API の形は routers に書く
# 保存の確定（commit）は services で行う

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Brand, FootProfile, ReferenceShoe, SizeChart, User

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
) -> list[tuple[ReferenceShoe, str]]:
    """その会員の普段の靴を、ブランド名と一緒に全部取る。足した順"""
    result = await db.execute(
        select(ReferenceShoe, Brand.name)
        .join(Brand, ReferenceShoe.brand_id == Brand.id)
        .where(ReferenceShoe.user_id == user_id)
        .order_by(ReferenceShoe.id)
    )
    return [(shoe, brand_name) for shoe, brand_name in result.all()]


async def find_reference_shoe(db: AsyncSession, reference_shoe_id: int) -> ReferenceShoe | None:
    """普段の靴を1つ取る。なければ None"""
    return await db.get(ReferenceShoe, reference_shoe_id)


async def find_brand_size_cm(db: AsyncSession, brand_id: int, size_label: str) -> float | None:
    """ブランド共通のサイズ表（model_id が None の行）から、表記サイズの cm を探す。なければ None

    普段の靴はモデルを選ばないので、ブランド共通の表だけを見る（docs/04 reference_shoes）
    """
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
    db: AsyncSession, user_id: int, brand_id: int, size_label: str, size_cm: float | None
) -> ReferenceShoe:
    """普段の靴を1足足す"""
    shoe = ReferenceShoe(user_id=user_id, brand_id=brand_id, size_label=size_label, size_cm=size_cm)
    db.add(shoe)
    await db.flush()
    return shoe


async def delete_reference_shoe(db: AsyncSession, shoe: ReferenceShoe) -> None:
    """普段の靴を1足消す"""
    await db.delete(shoe)
    await db.flush()

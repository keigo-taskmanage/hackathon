# 2.1 会員・足の情報（A-01〜A-07）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB の行を探す・足すだけ。アプリのルールは services に、API の形は routers に書く

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import User


async def find_user_by_firebase_uid(db: AsyncSession, firebase_uid: str) -> User | None:
    """Firebase の会員 ID で会員を1人探す。いなければ None"""
    result = await db.execute(select(User).where(User.firebase_uid == firebase_uid))
    return result.scalar_one_or_none()


async def add_user(db: AsyncSession, firebase_uid: str, email: str, nickname: str) -> User:
    """会員を1人足す。保存（commit）は services で行う"""
    user = User(firebase_uid=firebase_uid, email=email, nickname=nickname)
    db.add(user)
    # flush: DB に送って、id（と created_at）を決めてもらう。まだ確定（commit）はしない
    await db.flush()
    return user

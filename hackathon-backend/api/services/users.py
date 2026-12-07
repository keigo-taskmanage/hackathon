# 2.1 会員・足の情報（A-01〜A-07）の処理の中身（docs/06 3章の services）

from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.models import User
from api.repositories import users as users_repository


def _already_exists() -> AppError:
    return AppError(409, "USER_ALREADY_EXISTS", "すでに会員登録されています")


async def create_user(db: AsyncSession, claims: dict[str, Any], nickname: str) -> User:
    """A-01 会員登録。Firebase の会員 ID とメールアドレスはトークンの中身（claims）から取る

    - すでに登録済みなら 409 USER_ALREADY_EXISTS（docs/05 1.7）
    - トークンにメールアドレスがないなら 400 VALIDATION_ERROR
      （users.email は空にできない。メールで登録した人なら必ず入っている）
    """
    firebase_uid: str = claims["uid"]
    email: str | None = claims.get("email")
    if not email:
        raise AppError(400, "VALIDATION_ERROR", "メールアドレスが登録されていません")

    if await users_repository.find_user_by_firebase_uid(db, firebase_uid) is not None:
        raise _already_exists()

    try:
        user = await users_repository.add_user(db, firebase_uid, email, nickname)
        await db.commit()
    except IntegrityError:
        # 同時に2回押されると、上の確認を両方すり抜けることがある。
        # firebase_uid は UNIQUE なので、2つめの保存は DB に断られる → これも 409 にする
        await db.rollback()
        raise _already_exists() from None
    return user

# 2.1 会員・足の情報（A-01〜A-07）の処理の中身（docs/06 3章の services）

from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.models import FootProfile, ReferenceShoe, User
from api.repositories import masters as masters_repository
from api.repositories import users as users_repository

# ===== 会員（A-01） =====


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


# ===== 足の情報（A-03, A-04） =====


async def get_foot_profile(db: AsyncSession, user: User) -> FootProfile | None:
    """A-03 足の情報。未登録なら None（router が null の形にする。docs/05 3章）"""
    return await users_repository.find_foot_profile(db, user.id)


async def save_foot_profile(
    db: AsyncSession, user: User, foot_length: float, foot_width: str
) -> FootProfile:
    """A-04 足の情報を登録・更新する。あれば書き換え、なければ足す"""
    # rollback の後は user の値を読み直せなくなるので、先に取っておく
    user_id = user.id
    profile = await users_repository.find_foot_profile(db, user_id)
    if profile is None:
        try:
            profile = await users_repository.add_foot_profile(db, user_id, foot_length, foot_width)
            await db.commit()
            return profile
        except IntegrityError:
            # 初めての登録を同時に2回送ると、2つめは「もうある」と DB に断られる。
            # そのときは、先に入った行を書き換える
            await db.rollback()
            profile = await users_repository.find_foot_profile(db, user_id)
            assert profile is not None

    profile.foot_length = foot_length
    profile.foot_width = foot_width
    await db.commit()
    return profile


# ===== 普段の靴（A-05〜A-07） =====


async def get_reference_shoes(db: AsyncSession, user: User) -> list[tuple[ReferenceShoe, str]]:
    """A-05 普段の靴の一覧（靴とブランド名の組）"""
    return await users_repository.find_reference_shoes(db, user.id)


async def create_reference_shoe(
    db: AsyncSession, user: User, brand_id: int, size_label: str
) -> tuple[ReferenceShoe, str]:
    """A-06 普段の靴を追加する

    - ないブランドの ID なら 400 VALIDATION_ERROR（送った値が正しくないため）
    - size_cm はブランド共通のサイズ表から写す。表にないサイズなら None（docs/04 reference_shoes）
    - 件数は制限しない（1人1足かは画面で確かめる。docs/05 3章）
    """
    brand = await masters_repository.find_brand(db, brand_id)
    if brand is None:
        raise AppError(400, "VALIDATION_ERROR", "入力が正しくありません（body.brand_id）")

    size_cm = await users_repository.find_brand_size_cm(db, brand_id, size_label)
    shoe = await users_repository.add_reference_shoe(db, user.id, brand_id, size_label, size_cm)
    await db.commit()
    return shoe, brand.name


async def delete_reference_shoe(db: AsyncSession, user: User, reference_shoe_id: int) -> None:
    """A-07 普段の靴を削除する

    - ないなら 404 NOT_FOUND
    - 他人の靴なら 403 FORBIDDEN（docs/05 1.3）
    """
    shoe = await users_repository.find_reference_shoe(db, reference_shoe_id)
    if shoe is None:
        raise AppError(404, "NOT_FOUND", "普段の靴が見つかりません")
    if shoe.user_id != user.id:
        raise AppError(403, "FORBIDDEN", "この操作をする権限がありません")
    await users_repository.delete_reference_shoe(db, shoe)
    await db.commit()

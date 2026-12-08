# ログイン中の人を確かめる（docs/05 1.1・1.8）
#
# 流れ: フロントが「Authorization: Bearer <ID トークン>」をヘッダーに付けて送る
#   → Firebase Admin SDK で、トークンが本物で期限内かを確かめる
#   → トークンの中の firebase_uid で、users の会員を探す
#
# router での使い方（docs/05 3章の例と同じ）:
#   user: User = Depends(get_current_user)            … ログインが「必要」の API
#   user: User | None = Depends(get_optional_user)    … ログインが「任意」の API
#   claims: dict = Depends(get_firebase_claims)       … 会員登録（A-01）だけ

import asyncio
from typing import Any

import firebase_admin
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth, credentials
from google.auth.credentials import AnonymousCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_db
from api.errors import AppError
from api.models import User

# Firebase のプロジェクト（Cloud Run と同じ GCP プロジェクト。docs/06 の OPEN-R4）
# 手元でも本番でも同じ Firebase を使うので、環境変数にせずここに書く。
# 秘密の値ではない（フロントの firebaseConfig にも入っていて、ブラウザから見える）
FIREBASE_PROJECT_ID = "uttc-c10-watanabe-keigo-48adca"


class _TokenCheckOnly(credentials.Base):
    """トークンの確認だけに使う「鍵を持たない」ログイン情報

    トークンの確認は、Google が公開している鍵（誰でも取れる）でサインを確かめるだけなので、
    サービスアカウントの鍵も、Cloud Run の権限（IAM のロール）も要らない。
    ただし SDK をふつうに初期化すると「Google のログイン情報」を探しに行き、
    手元の PC には無いので失敗する。そこで「何も持たない」ログイン情報を渡す。
    ※ これでは Firebase の会員を作る・消すなどの管理の機能は使えない（今は使っていない）
    """

    def get_credential(self):
        return AnonymousCredentials()


_firebase_app = firebase_admin.initialize_app(
    _TokenCheckOnly(), {"projectId": FIREBASE_PROJECT_ID}, name="auth"
)

# 「Authorization: Bearer <トークン>」からトークンを取り出す
# - auto_error=False: ヘッダーがなくても FastAPI 自身はエラーにせず、None を渡してくる。
#   エラーの形を docs/05 1.3 にそろえるため、下で自分で AppError を投げる
# - /docs の画面に「Authorize」ボタンが出て、トークンを貼って試せるようにもなる
_bearer = HTTPBearer(auto_error=False)

# 手元の PC（WSL）の時計が数秒ずれていても、発行直後のトークンを
# 「まだ使えない」と断らないための余裕（秒）
CLOCK_SKEW_SECONDS = 10


async def _verify_token(token: str) -> dict[str, Any]:
    """トークンを確かめ、中身（claims）を返す。だめなら 401"""
    try:
        # Google から公開鍵を取ってくる（通信がある）ので、別のスレッドで動かし、
        # その間もほかのリクエストを止めないようにする
        return await asyncio.to_thread(
            auth.verify_id_token,
            token,
            app=_firebase_app,
            clock_skew_seconds=CLOCK_SKEW_SECONDS,
        )
    except auth.ExpiredIdTokenError:
        raise AppError(
            401, "UNAUTHORIZED", "ログインの期限が切れました。もう一度ログインしてください"
        ) from None
    except auth.InvalidIdTokenError:
        # 偽物・壊れている・別のプロジェクトのトークンなど
        raise AppError(401, "UNAUTHORIZED", "ログインしてください") from None
    # 公開鍵が取れない（Google との通信の失敗）などはサーバー側の問題なので、
    # ここでは捕まえず、errors.py が 500 INTERNAL_ERROR として返す


async def _find_user(db: AsyncSession, firebase_uid: str) -> User | None:
    result = await db.execute(select(User).where(User.firebase_uid == firebase_uid))
    return result.scalar_one_or_none()


async def get_firebase_claims(
    bearer: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict[str, Any]:
    """トークンの確認だけを行い、中身を返す。users は見ない。会員登録（A-01）で使う

    claims["uid"] が Firebase の会員 ID（users.firebase_uid に入れる値）、
    claims.get("email") がメールアドレス
    """
    if bearer is None:
        raise AppError(401, "UNAUTHORIZED", "ログインしてください")
    return await _verify_token(bearer.credentials)


async def get_current_user(
    claims: dict[str, Any] = Depends(get_firebase_claims),
    db: AsyncSession = Depends(get_db),
) -> User:
    """ログインが「必要」の API で使う。ログイン中の会員（User）を返す

    db は、同じリクエストの router が受け取る db と同じもの（FastAPI が1回だけ作って使い回す）
    """
    user = await _find_user(db, claims["uid"])
    if user is None:
        # Firebase には登録したが、A-01（ニックネームの登録）がまだの人（docs/05 1.1 の表）
        # フロントはこの code を見て、S-07 のニックネーム入力へ戻す
        raise AppError(403, "USER_NOT_REGISTERED", "会員登録が終わっていません")
    return user


async def get_optional_user(
    bearer: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    """ログインが「任意」の API で使う。ログインしていなければ None（docs/05 1.1 の表）

    - トークンが付いていない → None（ゲスト）
    - トークンが付いているのに、正しくない・期限切れ → 401
      （ゲストとして黙って続けると、ログインが切れたことにフロントが気づけないため）
    - トークンは正しいが、会員登録（A-01）がまだ → None（ゲストとして見せる）
    """
    if bearer is None:
        return None
    claims = await _verify_token(bearer.credentials)
    return await _find_user(db, claims["uid"])

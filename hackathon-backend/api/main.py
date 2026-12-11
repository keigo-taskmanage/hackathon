import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.database import engine
from api.errors import register_error_handlers
from api.routers import ai
from api.routers import hello
from api.routers import listings
from api.routers import masters
from api.routers import mypage
from api.routers import orders
from api.routers import recommendations
from api.routers import search
from api.routers import users

ALEMBIC_INI = Path(__file__).resolve().parent.parent / "alembic.ini"


def upgrade_database() -> None:
    """DB を最新にする（docs/06 5章「DB の変更の流れ」）。新しい手順ファイルがなければ何もしない"""
    # Alembic が何を実行したか（Running upgrade ...）をログに出す
    # Alembic は最初から「何もしない出口（NullHandler）」を持っているので、
    # 「画面に出す出口（StreamHandler）」があるかで判定する
    alembic_logger = logging.getLogger("alembic")
    if not any(isinstance(h, logging.StreamHandler) for h in alembic_logger.handlers):
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(levelname)s:     [alembic] %(message)s"))
        alembic_logger.addHandler(handler)
        alembic_logger.setLevel(logging.INFO)

    config = Config(str(ALEMBIC_INI))
    config.attributes["skip_logging_config"] = True  # uvicorn のログの設定を上書きしない
    command.upgrade(config, "head")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 起動時: DB を最新にする。失敗したら API は起動しない
    # （本番では新しい版が起動せず、古い版が動き続ける）
    # Alembic は中で自分の処理を待つ作りなので、別のスレッドで動かす
    await asyncio.to_thread(upgrade_database)

    yield

    await engine.dispose()


app = FastAPI(lifespan=lifespan)

# どのエラーも docs/05 1.3 の形で返す（api/errors.py）
# CORS より前に呼ぶ。add_middleware は「後に足したものほど外側」になるので、
# CORS を最後に足して一番外側にすると、エラーの返事にも CORS のヘッダーが付く
register_error_handlers(app)

# CORS: ブラウザから API を呼んでよいフロントの URL（docs/06 4章、docs/08 1-2）
# 末尾に / を付けない。Vercel の Preview の URL は許可しない（docs/08 P-8）
ALLOWED_ORIGINS = [
    "http://localhost:3000",  # 手元の React（npm start）
    "https://hackathon-tau-khaki.vercel.app",  # Vercel の本番
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

# URL の先頭に /api/v1 を付けて公開する router（docs/05 1.8）
# - 各 router のファイル（api/routers/〇〇.py）には prefix を書かない。ここでまとめて付ける
# - 新しい router ができたら、担当の API のチャットが、上の import の1行と、この一覧への1件を足す
#   （CLAUDE.md 3.6「共通ファイルと担当の分け方」。ここ以外の main.py は back 共通の担当）
V1_ROUTERS: list[APIRouter] = [
    masters.router,  # 2.2 マスタ（A-11〜A-14）
    users.router,  # 2.1 会員・足の情報（A-01〜A-07）
    search.router,  # 2.3 検索・閲覧（A-21〜A-23）
    listings.router,  # 2.4 出品（A-31・A-33〜A-37）
    ai.router,  # 2.4b AI の読み取り・判定（A-32・A-38）
    orders.router,  # 2.5 購入・取引（A-41〜A-45）
    mypage.router,  # 2.6 マイページ（A-51, A-52）
    recommendations.router,  # 2.7 機械学習（教師なし）（A-61）
]

for router in V1_ROUTERS:
    app.include_router(router, prefix="/api/v1")

# 疎通確認用の /hello だけは /api/v1 を付けない（docs/05 1.8）
app.include_router(hello.router)

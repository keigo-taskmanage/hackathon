# Alembic が手順ファイルを実行するときの設定（docs/06 5章「DB の変更の流れ」）
#
# 呼ばれ方は2つ:
# - API の起動時（api/main.py の upgrade_database）… 手元も本番も、DB を最新にする
# - コマンド（hackathon-backend/ で alembic ...）… 手順ファイルを作る・SQL を見るとき（back 共通）

import asyncio
from logging.config import fileConfig
from pathlib import Path

from alembic import context
from dotenv import load_dotenv
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

# コマンドで使うときは、手元の .env から DB の接続先を読む
# （すでに入っている環境変数は上書きしない。本番の Cloud Run には .env がないので何もしない）
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

import api.models  # noqa: E402, F401  テーブルの定義を読み込む（読み込まないと Alembic から見えない）
from api.database import DATABASE_URL, Base  # noqa: E402

config = context.config

# ログの設定は alembic.ini から読む。ただし API の起動時に呼ばれたときは、
# uvicorn のログの設定を上書きしてしまうので読まない
if config.config_file_name is not None and not config.attributes.get("skip_logging_config"):
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# 手順を実行している間、ほかの起動が同時に実行しないようにする MySQL のロックの名前
LOCK_NAME = "hackathon_migrations"
LOCK_TIMEOUT_SECONDS = 60


def run_migrations_offline() -> None:
    """DB につながずに、実行される SQL を表示する（alembic upgrade head --sql）"""
    context.configure(
        url=DATABASE_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    # Cloud Run で起動が重なっても、1つずつ順に実行する
    got_lock = connection.exec_driver_sql(
        f"SELECT GET_LOCK('{LOCK_NAME}', {LOCK_TIMEOUT_SECONDS})"
    ).scalar()
    if got_lock != 1:
        raise RuntimeError("DB の更新のロックを取れませんでした（ほかの起動が長く実行中）")
    # ここで一度確定しておく。しておかないと、Alembic が最後に確定（コミット）せず、
    # 初期データや「どこまで実行したか」の記録が消える（手元の試しで確認した）
    connection.commit()
    try:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
    finally:
        connection.exec_driver_sql(f"SELECT RELEASE_LOCK('{LOCK_NAME}')")
        connection.commit()


async def run_migrations_online() -> None:
    """DB につないで、手順を実行する"""
    engine = create_async_engine(DATABASE_URL, poolclass=pool.NullPool)
    try:
        async with engine.connect() as connection:
            await connection.run_sync(do_run_migrations)
    finally:
        await engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())

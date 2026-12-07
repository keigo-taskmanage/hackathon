# DB のテーブルの定義（docs/04 3章）
# 1テーブル = 1クラス。クラス名は単数形の PascalCase（例: Listing, ShoeModel。docs/05 1.5）
# クラスは api.database の Base を継承して作る
#
# テーブルを足す・変えるのは back 共通だけ。変えたら、Alembic の手順ファイルもセットで作る
# （CLAUDE.md 3.6、手順は alembic.ini の先頭のコメント）

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, false, func
from sqlalchemy.orm import Mapped, mapped_column

from api.database import Base


class User(Base):
    """会員（docs/04 users）。ログイン中の人は firebase_uid で特定する（api/auth.py）"""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Firebase の会員 ID。Firebase の決まりで最大 128 文字
    firebase_uid: Mapped[str] = mapped_column(String(128), unique=True)
    email: Mapped[str] = mapped_column(String(255))  # 表示用の写し（本物は Firebase 側）
    nickname: Mapped[str] = mapped_column(String(50))
    # 書かなければ、行を足した時刻を DB が入れる
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Purpose(Base):
    """用途（docs/04 purposes）。id は 1〜6 に固定（初期データは手順ファイルで入れる）"""

    __tablename__ = "purposes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(50))


class ConditionRank(Base):
    """状態ランク（docs/04 condition_ranks）。A〜D"""

    __tablename__ = "condition_ranks"

    rank: Mapped[str] = mapped_column(String(1), primary_key=True)
    description: Mapped[str] = mapped_column(String(255))
    sort_order: Mapped[int] = mapped_column(Integer)


class Brand(Base):
    """ブランド（docs/04 brands）。6つの用途の靴と、普段の靴の両方のブランドを入れる
    中身のデータは docs/04 の OPEN-D11（登山のブランド）が決まってから入れる"""

    __tablename__ = "brands"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)


class ShoeModel(Base):
    """靴のモデル（docs/04 shoe_models）。用途はモデルに持たせる
    中身のデータは docs/04 の OPEN-D11 が決まってから入れる"""

    __tablename__ = "shoe_models"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    brand_id: Mapped[int] = mapped_column(ForeignKey("brands.id"))
    purpose_id: Mapped[int] = mapped_column(ForeignKey("purposes.id"))
    name: Mapped[str] = mapped_column(String(200))
    model_code: Mapped[str] = mapped_column(String(50))  # 型番。タグの読み取り（F-20）の照合に使う
    is_wide: Mapped[bool] = mapped_column(Boolean, server_default=false())  # 書かなければ「ワイドではない」
    image_url: Mapped[str] = mapped_column(String(1000))  # メーカーの公式画像の URL

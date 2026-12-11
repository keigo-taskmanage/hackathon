# DB のテーブルの定義（docs/04 3章）
# 1テーブル = 1クラス。クラス名は単数形の PascalCase（例: Listing, ShoeModel。docs/05 1.5）
# クラスは api.database の Base を継承して作る
#
# テーブルを足す・変えるのは back 共通だけ。変えたら、Alembic の手順ファイルもセットで作る
# （CLAUDE.md 3.6、手順は alembic.ini の先頭のコメント）
#
# 型の決まり
# - cm の値（足長・size_cm など）は DECIMAL(4,1)。Python では float で受け取る（CM 型）
# - 「決まった文字だけ」の列（foot_width・status・kind など）は文字列。使える値は docs/05 1.6
# - created_at などの日時は、書かなければ DB が今の時刻を入れる

from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    false,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from api.database import Base

# cm の値: DB では DECIMAL(4,1)（例: 26.5。小数第1位までぴったり保存する）
# asdecimal=False: Python では Decimal ではなく float で受け取る（JSON にそのまま数字で返せる）
CM = Numeric(4, 1, asdecimal=False)


# ===== 会員 =====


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


class FootProfile(Base):
    """足の情報（docs/04 foot_profiles）。1人1件なので、user_id がそのまま主キー"""

    __tablename__ = "foot_profiles"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    foot_length: Mapped[float] = mapped_column(CM)  # 足長（cm）
    foot_width: Mapped[str] = mapped_column(String(10))  # normal（普通）／ wide（幅広）
    # onupdate: ORM で行を書き換えたときに、今の時刻に自動で直す
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )


class ReferenceShoe(Base):
    """普段履いている靴（docs/04 reference_shoes）。今は1人1足（画面で限る）"""

    __tablename__ = "reference_shoes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    brand_id: Mapped[int] = mapped_column(ForeignKey("brands.id"))  # adidas・NIKE・asics・New Balance
    # 普段の靴のモデル。画面で「一覧にない」を選んだら None
    model_id: Mapped[int | None] = mapped_column(ForeignKey("shoe_models.id"))
    size_label: Mapped[str] = mapped_column(String(20))  # 表記サイズ（例: "27.0"）
    # size_charts の size_cm を写す（モデル独自の表があればそれ、なければブランド共通の表）。
    # サイズ表にないときは None
    size_cm: Mapped[float | None] = mapped_column(CM)


# ===== マスタ =====


class Purpose(Base):
    """用途（docs/04 purposes）。id は 1〜7 に固定（初期データは手順ファイルで入れる）"""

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
    """ブランド（docs/04 brands）。登山の3社と、街歩き（普段の靴にも使う）の4社（初期データは手順ファイルで入れる）"""

    __tablename__ = "brands"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)


class ShoeModel(Base):
    """靴のモデル（docs/04 shoe_models）。用途は model_purposes で結ぶ（1つのモデルに複数あってよい）"""

    __tablename__ = "shoe_models"
    # 型番は、同じブランドの中では重ならない（docs/04「集めるデータの形」）
    __table_args__ = (
        UniqueConstraint("brand_id", "model_code", name="uq_shoe_models_brand_model_code"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    brand_id: Mapped[int] = mapped_column(ForeignKey("brands.id"))
    name: Mapped[str] = mapped_column(String(200))
    # 型番。タグの読み取り（F-20）の照合に使う。A-37 で足したモデルは、タグから読めなければ None
    model_code: Mapped[str | None] = mapped_column(String(50))
    is_wide: Mapped[bool] = mapped_column(Boolean, server_default=false())  # 書かなければ「ワイドではない」
    # メーカーの公式画像の URL。最初の1周は集めていないので None（画面は仮の画像を出す）
    image_url: Mapped[str | None] = mapped_column(String(1000))
    # 日本の定価（円、税込み）。予測価格（A-33）に使う。分からないモデル・A-37 で足したモデルは None
    retail_price_jpy: Mapped[int | None] = mapped_column(Integer)
    # 確かめたモデルなら True。A-37（出品者がタグの読み取りから足した）モデルは False（「未確認」）
    # 書かなければ True（初期データの CSV で入れたモデルは確かめてある）
    is_verified: Mapped[bool] = mapped_column(Boolean, server_default=true())


class ModelPurpose(Base):
    """モデルと用途を結ぶ（docs/04 model_purposes）。例: 登山にもキャンプにも使えるモデルは2行

    2つの列の組み合わせが主キーなので、同じ組を2回入れられない
    """

    __tablename__ = "model_purposes"

    model_id: Mapped[int] = mapped_column(ForeignKey("shoe_models.id"), primary_key=True)
    purpose_id: Mapped[int] = mapped_column(ForeignKey("purposes.id"), primary_key=True)


class SizeChart(Base):
    """サイズ表（docs/04 size_charts）。1行 = 1つの表記サイズ

    「サイズに合う」（F-06）は、足長が foot_length_min〜foot_length_max に入るか で判定する。
    モデル独自の表（model_id あり）があればそれを、なければブランド共通の表（model_id が None）を使う
    """

    __tablename__ = "size_charts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    brand_id: Mapped[int] = mapped_column(ForeignKey("brands.id"))
    model_id: Mapped[int | None] = mapped_column(ForeignKey("shoe_models.id"))
    size_label: Mapped[str] = mapped_column(String(20))  # 表記サイズ（例: "26.5"）
    foot_length_min: Mapped[float] = mapped_column(CM)
    foot_length_max: Mapped[float] = mapped_column(CM)
    size_cm: Mapped[float] = mapped_column(CM)  # メーカーのサイズ表に書かれている cm の数字


# ===== 出品・取引 =====


class Listing(Base):
    """出品（docs/04 listings）。「その他」の出品は model_id が None で、other_〇〇 に値を入れる"""

    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    model_id: Mapped[int | None] = mapped_column(ForeignKey("shoe_models.id"))
    other_brand_name: Mapped[str | None] = mapped_column(String(100))  # brands.name と同じ長さ
    other_model_name: Mapped[str | None] = mapped_column(String(200))  # shoe_models.name と同じ長さ
    other_purpose_id: Mapped[int | None] = mapped_column(ForeignKey("purposes.id"))
    size_label: Mapped[str] = mapped_column(String(20))
    size_cm: Mapped[float | None] = mapped_column(CM)  # 「その他」の出品は None
    condition_rank: Mapped[str] = mapped_column(ForeignKey("condition_ranks.rank"))
    price: Mapped[int] = mapped_column(Integer)  # 出品価格（円）
    purchase_year: Mapped[int] = mapped_column(Integer)  # 購入年度（西暦）
    predicted_price: Mapped[int | None] = mapped_column(Integer)  # 出品時に表示した予測価格
    description: Mapped[str | None] = mapped_column(Text)  # 説明文（長くてもよいように Text）
    item_name: Mapped[str | None] = mapped_column(String(200))  # 商品名（任意）。予測価格に使う
    color: Mapped[str | None] = mapped_column(String(50))  # 色（任意）。予測価格に使う
    # on_sale（出品中）／ sold（売れた）／ deleted（削除）。書かなければ on_sale
    status: Mapped[str] = mapped_column(String(10), server_default="on_sale")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )


class ListingImage(Base):
    """出品の写真（docs/04 listing_images）。size_tag が1枚、normal が3〜9枚"""

    __tablename__ = "listing_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"))
    url: Mapped[str] = mapped_column(String(1000))
    kind: Mapped[str] = mapped_column(String(10))  # normal（通常）／ size_tag（サイズタグ）
    sort_order: Mapped[int] = mapped_column(Integer)  # 表示の順番


class Order(Base):
    """購入と取引（docs/04 orders）

    listing_id が UNIQUE なので、1つの出品に購入は1件だけ。
    2人が同時に買おうとしても、2件目は DB が断る（二重購入を DB の仕組みで防ぐ）
    """

    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"), unique=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    price: Mapped[int] = mapped_column(Integer)  # 売れた価格（後で出品価格が変わっても残る）
    # purchased（購入済み）／ shipped（発送済み）／ delivered（到着済み）。書かなければ purchased
    status: Mapped[str] = mapped_column(String(10), server_default="purchased")
    purchased_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    shipped_at: Mapped[datetime | None] = mapped_column(DateTime)  # 発送ボタンを押すまで None
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime)  # 受け取りボタンを押すまで None


class FitReport(Base):
    """フィット報告（docs/04 fit_reports）。1回の購入につき1件（order_id が UNIQUE）"""

    __tablename__ = "fit_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), unique=True)
    # 選択肢は未決（docs/02 の OPEN-09）。決まるまでは文字列の列だけ用意する
    length_fit: Mapped[str] = mapped_column(String(20))
    width_fit: Mapped[str] = mapped_column(String(20))
    # 報告した時点の足の情報を写しておく（後で足の情報を変えても、報告時の値が残る）
    foot_length_at_report: Mapped[float] = mapped_column(CM)
    foot_width_at_report: Mapped[str] = mapped_column(String(10))  # normal ／ wide
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class ModelCluster(Base):
    """好みのグループ（docs/04 model_clusters）。教師なし学習の結果を手順ファイルで入れる"""

    __tablename__ = "model_clusters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)  # グループの番号（例: 1〜8）
    name: Mapped[str] = mapped_column(String(50))  # 画面に出す名前（例:「Samba・Gazelle 系」）


class ModelClusterWeight(Base):
    """グループごとの、モデルの重み（docs/04 model_cluster_weights）

    2つの列の組み合わせが主キー。会員のグループは、普段の靴のモデルの weight がいちばん大きいもの（A-61）
    """

    __tablename__ = "model_cluster_weights"

    cluster_id: Mapped[int] = mapped_column(ForeignKey("model_clusters.id"), primary_key=True)
    model_id: Mapped[int] = mapped_column(ForeignKey("shoe_models.id"), primary_key=True)
    # そのグループの人がそのモデルをどれだけよく見るか（大きいほどよく見る）
    weight: Mapped[float] = mapped_column(Numeric(6, 4, asdecimal=False))

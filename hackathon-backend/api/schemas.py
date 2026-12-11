# リクエスト・レスポンスの形（docs/05 3章）
# 送る値は 〇〇Request、返す値は 〇〇Response、一覧の1件分は 〇〇Item（docs/05 1.5）
# フロントの TypeScript の型と同じ名前にする

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


# =====================================================================
# 2.1 会員・足の情報（A-01〜A-07）… back 2.1 会員・足の情報 が担当
# =====================================================================


class UserCreateRequest(BaseModel):
    """A-01 会員登録で送る値。メールアドレスはトークンから取るので送らない"""

    # 1〜50 文字（docs/05 3章、docs/04 users.nickname）。外れたら 400 VALIDATION_ERROR
    nickname: str = Field(min_length=1, max_length=50)


class UserResponse(BaseModel):
    """A-01, A-02 で返す値（会員情報）"""

    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    user_id: int = Field(validation_alias="id")  # DB の列名は id
    email: str
    nickname: str


# 足の幅は normal（普通）／ wide（幅広）だけ（docs/05 1.6）。ほかの値は 400 VALIDATION_ERROR
FootWidth = Literal["normal", "wide"]


class FootProfileRequest(BaseModel):
    """A-04 足の情報で送る値。両方とも必須（docs/05 3章）"""

    # cm。0 より大きく、DB の列（小数第1位まで・4桁）に入る値だけ受け付ける
    foot_length: float = Field(gt=0, lt=1000)
    foot_width: FootWidth


class FootProfileResponse(BaseModel):
    """A-03, A-04 で返す値。未登録なら両方 null（docs/05 3章）"""

    model_config = ConfigDict(from_attributes=True)

    foot_length: float | None
    foot_width: FootWidth | None


class ReferenceShoeCreateRequest(BaseModel):
    """A-06 普段の靴の追加で送る値"""

    brand_id: int
    model_id: int | None = None  # 普段の靴のモデル。画面で「一覧にない」を選んだら null
    size_label: str = Field(min_length=1, max_length=20)  # 表記サイズ（タグのとおり。例: "27.0"）


class ReferenceShoeResponse(BaseModel):
    """A-05（配列の1件分）, A-06 で返す値"""

    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    reference_shoe_id: int = Field(validation_alias="id")  # DB の列名は id
    brand_id: int
    brand_name: str  # brands.name（services で付ける）
    model_id: int | None  # 「一覧にない」なら null
    model_name: str | None  # shoe_models.name。model_id が null なら null
    size_label: str


# =====================================================================
# 2.2 マスタ（A-11〜A-14）… back 2.2 マスタ が担当
# =====================================================================
# どの型も DB の行（models.py のクラス）から作る。
# - from_attributes=True: 辞書でなく、DB の行のオブジェクト（例: Purpose）からも値を読めるようにする
# - validate_by_name=True: purpose_id=2 のように、JSON の名前でも作れるようにする
# - Field(validation_alias="id"): DB の列は id だが、JSON では purpose_id のような名前で返す（docs/05 1.5）
#   validation_alias は「読むときの名前」だけを変える。返す JSON の名前は変数名（purpose_id）のまま


class BrandResponse(BaseModel):
    """A-11 ブランドの一覧の1件分"""

    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    brand_id: int = Field(validation_alias="id")
    name: str


class BrandModelResponse(BaseModel):
    """A-12 ブランドのモデルの一覧の1件分

    purpose_ids は shoe_models の列ではなく、model_purposes から作る（services で付ける）。
    そのため DB の行からそのままは作れず、routers で名前を指定して作る
    """

    model_config = ConfigDict(validate_by_name=True)

    model_id: int = Field(validation_alias="id")
    name: str
    model_code: str
    purpose_ids: list[int]  # 用途の ID（小さい順）。1つのモデルに複数あってよい（docs/04 model_purposes）


class PurposeResponse(BaseModel):
    """A-13 用途の一覧の1件分"""

    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    purpose_id: int = Field(validation_alias="id")
    name: str


class ConditionRankResponse(BaseModel):
    """A-14 状態ランクの一覧の1件分"""

    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    condition_rank: str = Field(validation_alias="rank")  # DB の列名は rank
    description: str


# =====================================================================
# 2.3 検索・閲覧（A-21〜A-23）… back 2.3 検索・閲覧 が担当
# =====================================================================
# どの型も、services が集めた値から routers で名前を指定して作る
# （モデル名・用途名・サムネイルなど、複数のテーブルから集めた値が入るため）

from pydantic import field_validator  # noqa: E402（ファイルの先頭は共通の場所なので、2.3 で使う分はここで読み込む）

# 状態ランク（docs/05 1.6）。ほかの値は 400 VALIDATION_ERROR
ConditionRankValue = Literal["A", "B", "C", "D"]


class ModelSearchParams(BaseModel):
    """A-21 モデルの検索で送る値（URL の ? 以降。docs/05 3章 A-21）

    例: ?keyword=モデルA&purpose_id=2&condition=A,B&price_max=15000&fit=true&sort=price_asc&page=1
    """

    keyword: str | None = Field(default=None, max_length=200)  # モデル名・ブランド名・型番
    purpose_id: int | None = None
    # 「A,B」のようにカンマでつないで送る（下の split_condition で ["A", "B"] に直す）
    condition: list[ConditionRankValue] | None = None
    brand_id: int | None = None
    price_min: int | None = Field(default=None, ge=0)
    price_max: int | None = Field(default=None, ge=0)
    fit: bool = True  # 初期値 true（docs/05 3章 A-21）
    sort: Literal["price_asc", "newest"] = "price_asc"
    page: int = Field(default=1, ge=1)
    per_page: int = Field(default=20, ge=1, le=100)  # docs/05 1.4。多すぎる指定は断る

    @field_validator("condition", mode="before")
    @classmethod
    def split_condition(cls, value: object) -> object:
        """「A,B」→ ["A", "B"]。空の文字（condition=）は「指定なし」にする"""
        # URL の ? 以降は、同じ名前が1つでも配列（["A,B"]）で届くことがあるので、両方に対応する
        if isinstance(value, list):
            value = ",".join(str(v) for v in value)
        if isinstance(value, str):
            parts = [part.strip() for part in value.split(",") if part.strip()]
            return parts or None
        return value


class ModelSearchItem(BaseModel):
    """A-21 モデルのカード1件分"""

    model_id: int
    brand_name: str
    model_name: str
    image_url: str | None  # まだ集めていないモデルは null（docs/04 shoe_models）
    purpose_names: list[str]
    min_price: int  # 条件に合う出品の中で一番安い価格
    listing_count: int  # 条件に合う出品の数


class OtherListingItem(BaseModel):
    """A-21 「その他」の出品（モデルなし）1件分"""

    listing_id: int
    brand_name: str  # listings.other_brand_name
    model_name: str  # listings.other_model_name
    purpose_names: list[str]  # 選んだ用途1つだけ
    size_label: str
    condition_rank: str
    price: int
    thumbnail_url: str | None


class ModelSearchResponse(BaseModel):
    """A-21 モデルの検索で返す値"""

    total: int  # 条件に合うモデルの数（other_listings は数えない）
    fit_applied: bool  # 実際に「サイズに合う」で絞り込んだか
    items: list[ModelSearchItem]
    other_listings: list[OtherListingItem]  # fit_applied が true のときは空


class SizeChartItem(BaseModel):
    """A-22 サイズ表の1行"""

    size_label: str
    size_cm: float
    foot_length_min: float
    foot_length_max: float


class ModelListingItem(BaseModel):
    """A-22 モデルの出品1件分"""

    listing_id: int
    size_label: str
    size_cm: float | None
    condition_rank: str
    price: int
    thumbnail_url: str | None


class ModelDetailResponse(BaseModel):
    """A-22 モデル詳細で返す値"""

    model_id: int
    brand_name: str
    model_name: str
    model_code: str
    is_wide: bool
    purpose_names: list[str]
    image_url: str | None
    my_fit_size: str | None  # ログインして足の情報がある人だけ。合うサイズがなければ null
    size_chart: list[SizeChartItem]
    listings: list[ModelListingItem]  # 全サイズの出品中（on_sale）だけ、安い順


class ListingImageItem(BaseModel):
    """A-23 出品の写真1枚分"""

    url: str
    kind: Literal["normal", "size_tag"]


class ListingDetailResponse(BaseModel):
    """A-23 出品詳細で返す値（A-35 も同じ形を返す）

    「その他」の出品は model_id・size_cm・foot_length_min・foot_length_max・is_my_fit が null
    """

    listing_id: int
    model_id: int | None
    brand_name: str
    model_name: str
    purpose_names: list[str]
    size_label: str
    size_cm: float | None
    foot_length_min: float | None
    foot_length_max: float | None
    is_my_fit: bool | None  # ゲスト・足の情報が未登録の人・「その他」の出品は null
    condition_rank: str
    price: int
    purchase_year: int
    item_name: str | None
    color: str | None
    description: str | None
    is_model_verified: bool | None  # A-37 で足した未確認のモデルなら false。「その他」は null
    status: Literal["on_sale", "sold", "deleted"]
    seller_nickname: str
    is_mine: bool  # ゲストなら false
    images: list[ListingImageItem]


# =====================================================================
# 2.4 出品（A-31・A-33〜A-37）… back 2.4 出品 が担当
# =====================================================================
# 長さの上限は DB の列に合わせる（docs/05 3章 A-34 の表）。超えたら 400 VALIDATION_ERROR
# 「その他」の出品の必須項目（other_* の3つ）や、モデル・サイズがあるかは
# DB を見ないと分からないので services で確かめる

from typing import Annotated  # noqa: E402（ファイルの先頭は共通の場所なので、2.4 で使う分はここで読み込む）

# 写真の URL（A-31 が返した URL をそのまま送る）。listing_images.url の長さ
ImageUrl = Annotated[str, Field(min_length=1, max_length=1000)]


class ImageUploadResponse(BaseModel):
    """A-31 画像のアップロードで返す値。そのままブラウザで開ける URL"""

    url: str


class PricePredictionRequest(BaseModel):
    """A-33 予測価格で送る値。「その他」の出品は model_id が null"""

    model_id: int | None = None
    size_label: str = Field(min_length=1, max_length=20)  # 今の学習したモデルでは使わない（形は変えない）
    condition_rank: ConditionRankValue
    item_name: str | None = Field(default=None, max_length=200)  # 商品名（任意。listings.item_name と同じ長さ）
    color: str | None = Field(default=None, max_length=50)  # 色（任意。listings.color と同じ長さ）


class PricePredictionResponse(BaseModel):
    """A-33 予測価格で返す値"""

    predicted_price: int


class _ListingFields(BaseModel):
    """A-34・A-35 で共通の項目（docs/05 3章 A-34）

    - モデルがあるとき: model_id を送る（other_* は使わない）
    - 「その他」のとき: model_id を null にして、other_brand_name・other_model_name・other_purpose_id を送る
    """

    model_id: int | None = None
    other_brand_name: str | None = Field(default=None, min_length=1, max_length=100)
    other_model_name: str | None = Field(default=None, min_length=1, max_length=200)
    other_purpose_id: int | None = None
    size_label: str = Field(min_length=1, max_length=20)
    condition_rank: ConditionRankValue
    price: int = Field(ge=1)  # 円
    purchase_year: int = Field(ge=1900, le=2100)  # 西暦。今年より先かは services で確かめる
    description: str | None = None
    item_name: str | None = Field(default=None, max_length=200)  # 商品名（任意）。予測価格（A-33）にも使う
    color: str | None = Field(default=None, max_length=50)  # 色（任意）。予測価格（A-33）にも使う
    image_urls: list[ImageUrl] = Field(min_length=3, max_length=9)  # サイズタグ以外の写真
    size_tag_image_url: ImageUrl


class ListingCreateRequest(_ListingFields):
    """A-34 出品するで送る値"""

    predicted_price: int | None = Field(default=None, ge=0)  # 出品時に表示した予測価格


class ListingCreateResponse(BaseModel):
    """A-34 出品するで返す値"""

    listing_id: int


class ListingUpdateRequest(_ListingFields):
    """A-35 出品を編集するで送る値。A-34 から predicted_price を除いたもの。全項目を送る"""


class ModelCreateRequest(BaseModel):
    """A-37 新しいモデルを足すで送る値（タグの読み取りで、一覧にないモデルを足すとき）"""

    brand_id: int
    name: str = Field(min_length=1, max_length=200)  # shoe_models.name と同じ長さ
    model_code: str | None = Field(default=None, max_length=50)  # 型番。タグから読めなければ null


class ModelCreateResponse(BaseModel):
    """A-37 新しいモデルを足すで返す値。同じモデルがすでにあれば、そのモデル"""

    model_id: int
    brand_id: int
    name: str
    model_code: str | None
    is_verified: bool  # A-37 で足したモデルは false（「未確認」）


# =====================================================================
# 2.4b AI の読み取り・判定（A-32・A-38）… back 2.4b AI が担当
# =====================================================================
# 送る写真の URL は A-31 が返したバケットの URL だけ。それ以外の 400 は services で確かめる（docs/05 1.2）


class TagRecognitionRequest(BaseModel):
    """A-32 サイズタグの読み取りで送る値（A-31 で送ったタグの写真の URL）"""

    image_url: str = Field(min_length=1, max_length=1000)


class TagRecognitionResponse(BaseModel):
    """A-32 サイズタグの読み取りで返す値。分からないものは null"""

    brand_id: int | None  # brands で見つかったときだけ
    brand_name: str | None  # 見つかれば DB の名前、なければタグから読んだ文字
    model_id: int | None  # shoe_models で見つかったときだけ
    model_name: str | None
    model_code: str | None
    color: str | None
    size_label: str | None  # cm の数字で小数第1位まで（例: "26.5"）。US・UK しか読めなければ null


class ConditionPredictionRequest(BaseModel):
    """A-38 状態の判定で送る値（A-31 で送った履き口の写真の URL）"""

    image_url: str = Field(min_length=1, max_length=1000)


class ConditionPredictionResponse(BaseModel):
    """A-38 状態の判定で返す値。判定できないときは level・condition_rank が null"""

    level: int | None  # 履き口の 4 段階（1〜4）
    condition_rank: ConditionRankValue | None  # 1→A・2→B・3→C・4→D（docs/07 H-1）
    reason: str  # 日本語で 100 文字まで


# =====================================================================
# 2.5 購入・取引（A-41〜A-45）… back 2.5 購入・取引 が担当
# =====================================================================
# どの型も、services が集めた値から名前を指定して作る

from datetime import datetime  # noqa: E402（ファイルの先頭は共通の場所なので、2.5 で使う分はここで読み込む）

from pydantic import PlainSerializer  # noqa: E402

# 日時は ISO 8601 の UTC の文字列（docs/05 1.6。例: "2026-12-02T09:30:00Z"）。
# DB の日時はタイムゾーンを持たない UTC の値なので、末尾に Z を付けて返す
UtcDatetime = Annotated[
    datetime, PlainSerializer(lambda value: value.strftime("%Y-%m-%dT%H:%M:%SZ"), return_type=str)
]

# 取引の status（docs/05 1.6）
OrderStatus = Literal["purchased", "shipped", "delivered"]

# フィット報告の長さ・幅は5段階（docs/05 1.6）。ほかの値は 400 VALIDATION_ERROR
FitValue = Literal["too_small", "slightly_small", "just", "slightly_large", "too_large"]


class PurchaseResponse(BaseModel):
    """A-41 購入するで返す値"""

    order_id: int
    status: OrderStatus


class FitReportCreateRequest(BaseModel):
    """A-45 フィット報告で送る値。両方とも必須（足の寸法はバックが foot_profiles から写す）"""

    length_fit: FitValue
    width_fit: FitValue


class FitReportResponse(BaseModel):
    """A-45 フィット報告で返す値。A-42〜A-44 の fit_report にも入る"""

    length_fit: FitValue
    width_fit: FitValue


class OrderDetailResponse(BaseModel):
    """A-42〜A-44 で返す値（docs/05 3章 A-42〜A-44）"""

    order_id: int
    listing_id: int
    my_role: Literal["buyer", "seller"]
    status: OrderStatus
    brand_name: str
    model_name: str
    size_label: str
    condition_rank: ConditionRankValue
    price: int  # 売れた価格（orders.price）
    thumbnail_url: str | None
    purchased_at: UtcDatetime
    shipped_at: UtcDatetime | None
    delivered_at: UtcDatetime | None
    fit_report: FitReportResponse | None  # 報告していなければ null


# =====================================================================
# 2.6 マイページ（A-51, A-52）… back 2.6 マイページ が担当
# =====================================================================
# 1件分の型は、services が集めた値から名前を指定して作る
# 日時（UtcDatetime）・取引の status（OrderStatus）は 2.5 の型を使う

# 出品の status（docs/05 1.6）。A-51 で絞り込めるのは on_sale と sold だけ
# （deleted の出品は返さない決まりなので、?status=deleted は 400 VALIDATION_ERROR）
ListingStatus = Literal["on_sale", "sold", "deleted"]


class MyListingsParams(BaseModel):
    """A-51 自分の出品の一覧で送る値（URL の ? 以降）。例: ?status=on_sale&page=1&per_page=20"""

    status: Literal["on_sale", "sold"] | None = None  # 指定なし = on_sale と sold の両方
    page: int = Field(default=1, ge=1)
    per_page: int = Field(default=20, ge=1, le=100)  # docs/05 1.4。上限は A-21 と同じ


class MyListingItem(BaseModel):
    """A-51 の1件分"""

    listing_id: int
    brand_name: str
    model_name: str
    size_label: str
    price: int  # 出品価格（listings.price）
    thumbnail_url: str | None
    status: ListingStatus
    order_id: int | None  # 売れていなければ null
    order_status: OrderStatus | None  # 売れていなければ null


class MyListingsResponse(BaseModel):
    """A-51 で返す値"""

    total: int
    items: list[MyListingItem]


class MyOrdersParams(BaseModel):
    """A-52 自分が購入した取引の一覧で送る値（URL の ? 以降）。例: ?page=1&per_page=20"""

    page: int = Field(default=1, ge=1)
    per_page: int = Field(default=20, ge=1, le=100)


class MyOrderItem(BaseModel):
    """A-52 の1件分"""

    order_id: int
    brand_name: str
    model_name: str
    size_label: str
    price: int  # 売れた価格（orders.price）
    thumbnail_url: str | None
    order_status: OrderStatus
    purchased_at: UtcDatetime


class MyOrdersResponse(BaseModel):
    """A-52 で返す値"""

    total: int
    items: list[MyOrderItem]


# =====================================================================
# 2.7 機械学習（教師なし）（A-61）… back 2.7 機械学習 が担当
# =====================================================================
# どの型も、services が集めた値から名前を指定して作る
# 状態ランクは 2.3 の型（ConditionRankValue）を使う


class RecommendationItem(BaseModel):
    """A-61 おすすめの出品1件分"""

    listing_id: int
    model_id: int
    brand_name: str
    model_name: str
    size_label: str
    condition_rank: ConditionRankValue
    price: int
    thumbnail_url: str | None
    is_my_fit: bool  # A-21 の「合うサイズ」と同じ判定。足の情報がなければ false


class RecommendationResponse(BaseModel):
    """A-61 あなたへのおすすめで返す値。グループがないときは cluster_id・cluster_name が null、items が空"""

    cluster_id: int | None
    cluster_name: str | None
    items: list[RecommendationItem]

# リクエスト・レスポンスの形（docs/05 3章）
# 送る値は 〇〇Request、返す値は 〇〇Response、一覧の1件分は 〇〇Item（docs/05 1.5）
# フロントの TypeScript の型と同じ名前にする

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
    """A-12 ブランドのモデルの一覧の1件分"""

    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    model_id: int = Field(validation_alias="id")
    name: str
    model_code: str
    purpose_id: int  # DB の列名も purpose_id なので、alias は要らない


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

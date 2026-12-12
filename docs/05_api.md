# 05. API 設計

> ステータス: ドラフト（v0.2）
> 最終更新: 2026-12-12 02:44
> 関連: [02_requirements.md](02_requirements.md), [03_screens.md](03_screens.md), [04_database.md](04_database.md)

## 0. 前提

| 項目 | 内容 |
|---|---|
| バックエンド | Python（指定）＋ FastAPI |
| フロントエンド | React（指定） |
| AI API | **OpenAI API**（2026-12-11 に Gemini から変更。Keigo の決定）。サイズタグの読み取り（A-32 / F-20）に使う |
| 認証 | Firebase Authentication |
| データ形式 | JSON |
| URL の先頭 | `/api/v1`（以下では省略して書く） |

### 用語
| 用語 | 意味 |
|---|---|
| エンドポイント | API の窓口。「メソッド ＋ URL」の組み合わせ |
| メソッド | 何をしたいか。GET（取得）、POST（作成・操作）、PUT（更新）、DELETE（削除） |
| リクエスト | フロントから送るデータ |
| レスポンス | バックエンドから返ってくるデータ |
| ステータスコード | 結果を表す番号。200 番台は成功、400 番台はフロント側の問題、500 番台はサーバー側の問題 |

## 1. 共通のルール

### 1.1 認証の流れ
```
[React] Firebase でログイン → ID トークンを受け取る
   │  リクエストのヘッダーに付けて送る
   │  Authorization: Bearer <ID トークン>
   ▼
[FastAPI] Firebase Admin SDK でトークンを確認 → firebase_uid から users の会員を特定
```
- 「ログイン」欄が **必要** の API は、トークンがないと 401 を返す
- 「任意」の API は、トークンがあれば会員向けの情報（例: 自分に合うサイズ）も返す

トークンと会員の状態ごとの扱い:

| 状態 | 「必要」の API（`get_current_user`） | 「任意」の API（`get_optional_user`） |
|---|---|---|
| トークンなし | 401 `UNAUTHORIZED` | ゲスト（`None`） |
| トークンが正しくない・期限切れ | 401 `UNAUTHORIZED` | **401 `UNAUTHORIZED`**（ゲストにしない。付けたのに通らないのは異常なので、フロントに気づかせる） |
| トークンは正しいが、users にいない（A-01 の前） | 403 `USER_NOT_REGISTERED`（フロントはこれを見て S-07 のニックネーム入力へ戻す） | ゲスト（`None`） |
| 会員 | 会員（`User`） | 会員（`User`） |

- トークンの確認は Google の公開鍵で行う。Cloud Run の特別な権限やサービスアカウントの鍵は要らない
- Firebase のプロジェクト ID は、手元と本番で同じなので `auth.py` に直接書く（環境変数にしない）

### 1.2 AI API（OpenAI）の呼び出し
- 2026-12-11 から OpenAI API を使う（前は Gemini の予定だった）
- **AI の API はバックエンドからだけ呼ぶ**。API キーをフロントに置くと、誰でも見られてしまうため
- 呼ぶのは A-32（タグの読み取り）と A-38（状態の判定）だけ。どちらも 2.4b（back 2.4b AI、ファイルは `ai.py`）にまとめる（2026-12-12）
- キーは環境変数 `OPENAI_API_KEY`（06 の4章）。コードやログに書かない
- 送る写真は、**A-31 が返したこのアプリのバケットの URL だけ**受け付ける（`https://storage.googleapis.com/<GCS_BUCKET_NAME>/` で始まるもの）。ほかの URL なら 400 `VALIDATION_ERROR`（知らない URL を OpenAI に渡さないため）
- OpenAI が 20 秒以内に返らない・エラーのときは 503 `AI_UNAVAILABLE`。**AI が使えなくても出品はできる**（フロントは手で選ぶ形に戻す）

### 1.3 エラーの形
```json
{
  "error": {
    "code": "LISTING_SOLD_OUT",
    "message": "この商品はすでに売り切れです"
  }
}
```

| ステータス | 意味 | 例 |
|---|---|---|
| 400 | 入力が正しくない | 必須項目がない、自分の出品を買おうとした |
| 401 | ログインしていない | トークンがない・期限切れ |
| 403 | 権限がない | 他人の出品を編集しようとした |
| 404 | 見つからない | 存在しない出品 ID |
| 409 | 状態がぶつかった | すでに売り切れ（同時購入で負けた場合も） |
| 500 | サーバーの問題 | 予期しないエラー |

### 1.4 一覧のページ分け
検索・出品・購入の一覧（A-21, A-51, A-52）は `?page=1&per_page=20` で分けて取得する。レスポンスに `total`（全件数）を含める。それ以外の短い一覧（マスタ・普段の靴）は、ページ分けせず配列 `[ ... ]` だけを返す。

### 1.5 名前の決まり
今あるコード（`ChatResponse`, `create_chat`, `ModelCard` など）の書き方に合わせる。

| もの | 書き方 | 例 |
|---|---|---|
| JSON の項目名 | snake_case。**フロントでもそのまま使う**（変換しない） | `condition_rank` |
| フロントの関数 | camelCase（動詞から始める） | `purchaseListing` |
| バックの関数 | snake_case。**フロントの関数と同じ単語にする** | `purchase_listing` |
| 型（TypeScript / Pydantic） | PascalCase。**両方で同じ名前にする** | `PurchaseResponse` |
| 送る値の型 | `〇〇Request` | `ListingCreateRequest` |
| 返る値の型 | `〇〇Response`。一覧の1件分は `〇〇Item` | `ModelSearchItem` |
| DB のクラス（`models.py`） | 単数形の PascalCase | `Listing`, `ShoeModel` |

- JSON の ID は `id` ではなく `listing_id` のように何の ID か分かる名前にする。DB の列は `id` なので、`schemas.py` で `Field(validation_alias="id")` などを使って対応させる

### 1.6 値の書き方
| 種類 | 形 | 例 |
|---|---|---|
| 金額 | 整数（円） | `9000` |
| 日時 | ISO 8601 の文字列（UTC） | `"2026-12-02T09:30:00Z"` |
| 値がない | 項目を省かず `null` を入れる | `"description": null` |
| 表記サイズ | 文字列。cm の数字で小数第1位まで（04 の size_charts.csv） | `"26.5"` |
| 足の長さ・サイズの cm | 数値（cm、小数第1位まで） | `26.5` |

決まった文字だけを使う項目:

| 項目 | 使える値 |
|---|---|
| `condition_rank` | `A` / `B` / `C` / `D` |
| 出品の `status` | `on_sale` / `sold` / `deleted` |
| 取引の `status`（`order_status`） | `purchased` / `shipped` / `delivered` |
| 写真の `kind` | `normal` / `size_tag` |
| `foot_width` | `normal`（普通）/ `wide`（幅広） |
| `my_role` | `buyer` / `seller` |
| `length_fit` / `width_fit` | `too_small`（小さい）/ `slightly_small`（やや小さい）/ `just`（ちょうど）/ `slightly_large`（やや大きい）/ `too_large`（大きい） |

### 1.7 エラーコード
| ステータス | code | 場合 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | 入力が正しくない。message に間違った項目の名前を入れる（例: 「入力が正しくありません（body.price）」） |
| 400 | `CANNOT_BUY_OWN_LISTING` | 自分の出品を買おうとした |
| 401 | `UNAUTHORIZED` | トークンがない・期限切れ |
| 403 | `FORBIDDEN` | 権限がない |
| 403 | `USER_NOT_REGISTERED` | Firebase には登録済みだが、A-01 がまだ |
| 404 | `NOT_FOUND` | 見つからない（存在しない URL も含む） |
| 405 | `METHOD_NOT_ALLOWED` | URL は合っているが、メソッドが違う（例: `POST /hello`） |
| 409 | `USER_ALREADY_EXISTS` | A-01 を2回呼んだ |
| 409 | `LISTING_SOLD_OUT` | すでに売り切れ。売れた出品を編集・削除しようとしたとき（A-35, A-36）も |
| 409 | `INVALID_ORDER_STATUS` | 順番が違う操作（発送前の受け取り、到着前のフィット報告など） |
| 409 | `FIT_REPORT_ALREADY_EXISTS` | フィット報告が2回目 |
| 503 | `AI_UNAVAILABLE` | AI（OpenAI）が使えない・時間切れ（A-32・A-38）。フロントは「読み取れませんでした。手で選んでください」（A-38 は「判定できませんでした。状態を選んでください」）と出して、手で選べるようにする |
| 500 | `INTERNAL_ERROR` | 予期しないエラー |

- **注意（back 共通）**: FastAPI は入力エラーのとき、初期設定では 422 と別の形（`{"detail": ...}`）を返す。1.3 の形と 400 に変える処理（例外ハンドラー）が必要

### 1.8 ファイルと共通の関数
1つのファイルを2つのチャットが同時に触らないように、**2章の見出しごとに1ファイル**にする。

| 2章の見出し | フロント `src/api/` | バック `api/routers/` |
|---|---|---|
| 2.1 会員・足の情報 | `users.ts` | `users.py` |
| 2.2 マスタ | `masters.ts` | `masters.py` |
| 2.3 検索・閲覧 | `search.ts` | `search.py` |
| 2.4 出品 | `listings.ts` | `listings.py` |
| 2.5 購入・取引 | `orders.ts` | `orders.py` |
| 2.6 マイページ | `mypage.ts` | `mypage.py` |
| 2.4b AI の読み取り・判定（2026-12-12） | `ai.ts`（**front 共通が作る**。ページのチャットは使うだけ） | `ai.py`（back 2.4b） |
| 2.7 機械学習（教師なし） | `recommendations.ts`（front S-01） | `recommendations.py`（back 2.7） |

- フロントの型は、関数と同じファイルに書いて `export` する
- 共通の部品（front 共通 / back 共通が作る）:

| 場所 | 名前 | 役割 |
|---|---|---|
| フロント `src/api/client.ts` | `apiFetch<T>(path, options)` | URL の先頭とトークンを付けて送り、JSON を `T` 型で返す。失敗したら `ApiError` を投げる |
| フロント `src/api/client.ts` | `apiFetch<T>(path, options)` の URL | `REACT_APP_API_URL` ＋ `/api/v1` ＋ `path` |
| フロント `src/api/client.ts` | `ApiError` | `status`・`code`・`message` を持つエラー |
| バック `api/auth.py` | `get_current_user` | トークンを確認し、会員（`User`）を返す。「必要」の API で使う |
| バック `api/auth.py` | `get_optional_user` | 未ログインなら `None` を返す。「任意」の API で使う |
| バック `api/auth.py` | `get_firebase_claims` | トークンの確認だけを行う。会員登録前の A-01 で使う |
| バック `api/errors.py` | `AppError(status, code, message)` | 1.3 の形のエラーを返すために投げる |

- バックの URL の先頭の `/api/v1` は、**`main.py` でまとめて付ける**（`app.include_router(router, prefix="/api/v1")`）。各 router には書かない。`/hello` だけは付けない（フロントからは呼ばない。Cloud Run が動いているかを、ブラウザや curl で確かめるために残す）

#### フロントの中だけで使う code
1.3 の形の返事が来なかったとき、`ApiError` には次の値を入れる。**バックはこの code を返さない。**

| code | status | 場合 |
|---|---|---|
| `NETWORK_ERROR` | `0` | 通信そのものが失敗した（CORS で止められた、オフライン、API が止まっている） |
| `UNKNOWN_ERROR` | 返ってきた値のまま | 返事が 1.3 の形でない（Cloud Run の手前で返る HTML のエラー画面など） |

## 2. API の一覧

### 2.1 会員・足の情報
| ID | メソッド | URL | 内容 | ログイン | 機能 | 画面 |
|---|---|---|---|---|---|---|
| A-01 | POST | /users | 会員登録（Firebase で登録した後、ニックネームを登録） | 必要 | F-01 | S-07 |
| A-02 | GET | /users/me | 自分の会員情報 | 必要 | F-02 | S-10 |
| A-03 | GET | /users/me/foot-profile | 足の情報を取得 | 必要 | F-03 | S-09 |
| A-04 | PUT | /users/me/foot-profile | 足の情報を登録・更新 | 必要 | F-03 | S-09 |
| A-05 | GET | /users/me/reference-shoes | 普段の靴の一覧 | 必要 | F-03 | S-09 |
| A-06 | POST | /users/me/reference-shoes | 普段の靴を追加 | 必要 | F-03 | S-09 |
| A-07 | DELETE | /users/me/reference-shoes/{id} | 普段の靴を削除 | 必要 | F-03 | S-09 |

ログアウトは Firebase 側で行うため、API は不要。

### 2.2 マスタ（選択肢の取得）
| ID | メソッド | URL | 内容 | ログイン | 画面 |
|---|---|---|---|---|---|
| A-11 | GET | /brands | ブランドの一覧 | 不要 | S-09, S-12 |
| A-12 | GET | /brands/{id}/models | ブランドのモデルの一覧。**ないブランドの ID なら 404 `NOT_FOUND`**（モデルが0件のブランドは空の配列 `[]`） | 不要 | S-12 |
| A-13 | GET | /purposes | 用途の一覧 | 不要 | S-01, S-13 |
| A-14 | GET | /condition-ranks | 状態ランクの一覧 | 不要 | S-01, S-13 |

### 2.3 検索・閲覧
| ID | メソッド | URL | 内容 | ログイン | 機能 | 画面 |
|---|---|---|---|---|---|---|
| A-21 | GET | /models/search | モデルの検索（絞り込み・並び替え） | 任意 | F-05, F-06 | S-02 |
| A-22 | GET | /models/{id} | モデル詳細（サイズ表・合うサイズ・出品の一覧） | 任意 | F-06, F-07 | S-03 |
| A-23 | GET | /listings/{id} | 出品詳細 | 任意 | F-07 | S-04 |

### 2.4 出品
| ID | メソッド | URL | 内容 | ログイン | 機能 | 画面 |
|---|---|---|---|---|---|---|
| A-31 | POST | /images | 画像のアップロード（URL を返す） | 必要 | F-09 | S-12, S-13 |
| A-33 | POST | /listings/price-prediction | 予測価格を返す（教師あり学習） | 必要 | F-10, F-16 | S-13 |
| A-34 | POST | /listings | 出品する | 必要 | F-09 | S-13 |
| A-35 | PUT | /listings/{id} | 出品を編集する | 必要 | F-11 | S-15 |
| A-36 | DELETE | /listings/{id} | 出品を削除する（status を deleted にする） | 必要 | F-11 | S-15 |
| A-37 | POST | /models | 新しいモデルを足す（未確認） | 必要 | F-21 | S-12, S-09 |

### 2.4b AI の読み取り・判定（OpenAI。2026-12-12 に 2.4 から分けた）
| ID | メソッド | URL | 内容 | ログイン | 機能 | 画面 |
|---|---|---|---|---|---|---|
| A-32 | POST | /listings/tag-recognition | サイズタグの写真からブランド・モデル・色・サイズを読み取る（OpenAI） | 必要 | F-20 | S-12, S-09 |
| A-38 | POST | /listings/condition-prediction | 履き口の写真から状態（A〜D）を判定する（OpenAI） | 必要 | F-17 | S-13 |

- URL は `/listings/...` のままだが、ファイルは `ai.py`（routers・services とも）。2.4（`listings.py`）とは別のチャット（back 2.4b）が作る

### 2.5 購入・取引
| ID | メソッド | URL | 内容 | ログイン | 機能 | 画面 |
|---|---|---|---|---|---|---|
| A-41 | POST | /listings/{id}/purchase | 購入する | 必要 | F-08 | S-05 |
| A-42 | GET | /orders/{id} | 取引の詳細 | 必要 | F-13 | S-11 |
| A-43 | POST | /orders/{id}/ship | 発送した（売り手だけ） | 必要 | F-13 | S-11 |
| A-44 | POST | /orders/{id}/deliver | 受け取った（買い手だけ） | 必要 | F-13 | S-11 |
| A-45 | POST | /orders/{id}/fit-report | フィット報告（買い手だけ・到着後） | 必要 | F-14 | S-11 |

### 2.6 マイページ
| ID | メソッド | URL | 内容 | ログイン | 機能 | 画面 |
|---|---|---|---|---|---|---|
| A-51 | GET | /users/me/listings | 自分の出品の一覧（`?status=on_sale` などで絞り込み） | 必要 | F-12 | S-10 |
| A-52 | GET | /users/me/orders | 自分が購入した取引の一覧 | 必要 | F-12 | S-10 |

### 2.7 機械学習（教師なし）
| ID | メソッド | URL | 内容 | ログイン | 機能 | 画面 |
|---|---|---|---|---|---|---|
| A-61 | GET | /recommendations | あなたへのおすすめの出品 | 必要 | F-15 | S-01 |

### 2.8 関数名と型の名前
| ID | フロントの関数 | バックの関数 | 送る値 | 返る値 | 成功 |
|---|---|---|---|---|---|
| A-01 | `createUser` | `create_user` | `UserCreateRequest` | `UserResponse` | 201 |
| A-02 | `getMe` | `get_me` | ― | `UserResponse` | 200 |
| A-03 | `getFootProfile` | `get_foot_profile` | ― | `FootProfileResponse` | 200 |
| A-04 | `saveFootProfile` | `save_foot_profile` | `FootProfileRequest` | `FootProfileResponse` | 200 |
| A-05 | `getReferenceShoes` | `get_reference_shoes` | ― | `ReferenceShoeResponse[]` | 200 |
| A-06 | `createReferenceShoe` | `create_reference_shoe` | `ReferenceShoeCreateRequest` | `ReferenceShoeResponse` | 201 |
| A-07 | `deleteReferenceShoe` | `delete_reference_shoe` | ― | なし | 204 |
| A-11 | `getBrands` | `get_brands` | ― | `BrandResponse[]` | 200 |
| A-12 | `getBrandModels` | `get_brand_models` | ― | `BrandModelResponse[]` | 200 |
| A-13 | `getPurposes` | `get_purposes` | ― | `PurposeResponse[]` | 200 |
| A-14 | `getConditionRanks` | `get_condition_ranks` | ― | `ConditionRankResponse[]` | 200 |
| A-21 | `searchModels` | `search_models` | `ModelSearchParams`（URL の ? 以降） | `ModelSearchResponse` | 200 |
| A-22 | `getModel` | `get_model` | ― | `ModelDetailResponse` | 200 |
| A-23 | `getListing` | `get_listing` | ― | `ListingDetailResponse` | 200 |
| A-31 | `uploadImage` | `upload_image` | 画像ファイル（multipart の `file`） | `ImageUploadResponse` | 201 |
| A-32 | `recognizeSizeTag` | `recognize_size_tag` | `TagRecognitionRequest` | `TagRecognitionResponse` | 200 |
| A-33 | `predictPrice` | `predict_price` | `PricePredictionRequest` | `PricePredictionResponse` | 200 |
| A-34 | `createListing` | `create_listing` | `ListingCreateRequest` | `ListingCreateResponse` | 201 |
| A-35 | `updateListing` | `update_listing` | `ListingUpdateRequest` | `ListingDetailResponse` | 200 |
| A-36 | `deleteListing` | `delete_listing` | ― | なし | 204 |
| A-37 | `createModel` | `create_model` | `ModelCreateRequest` | `ModelCreateResponse` | 201（同じモデルがあれば 200） |
| A-38 | `predictCondition` | `predict_condition` | `ConditionPredictionRequest` | `ConditionPredictionResponse` | 200 |
| A-41 | `purchaseListing` | `purchase_listing` | ― | `PurchaseResponse` | 201 |
| A-42 | `getOrder` | `get_order` | ― | `OrderDetailResponse` | 200 |
| A-43 | `shipOrder` | `ship_order` | ― | `OrderDetailResponse` | 200 |
| A-44 | `deliverOrder` | `deliver_order` | ― | `OrderDetailResponse` | 200 |
| A-45 | `createFitReport` | `create_fit_report` | `FitReportCreateRequest` | `FitReportResponse` | 201 |
| A-51 | `getMyListings` | `get_my_listings` | `MyListingsParams`（URL の ? 以降） | `MyListingsResponse` | 200 |
| A-52 | `getMyOrders` | `get_my_orders` | `MyOrdersParams`（URL の ? 以降） | `MyOrdersResponse` | 200 |
| A-61 | `getRecommendations` | `get_recommendations` | ― | `RecommendationResponse` | 200 |

- A-61 の routers のファイルは `recommendations.py`（back 2.7）
- バックの関数は routers の関数名。services と repositories の関数名は、back チャットが決めてよい
- **注意（back 2.3）**: FastAPI は上に書いた URL から順に調べる。`/models/search` を `/models/{id}` より**上**に書かないと、`search` が ID として扱われてしまう

## 3. 主な API の詳細

### A-01〜A-07 会員・足の情報
```json
// A-01 送る値 UserCreateRequest（メールアドレスはトークンから取るので送らない）
{ "nickname": "けいご" }  // 1〜50 文字
// A-01, A-02 返る値 UserResponse
{ "user_id": 1, "email": "user@example.com", "nickname": "けいご" }
// A-04 送る値 FootProfileRequest ／ A-03, A-04 返る値 FootProfileResponse（同じ形）
{ "foot_length": 26.5, "foot_width": "normal" }
// A-06 送る値 ReferenceShoeCreateRequest
{ "brand_id": 2, "model_id": 31, "size_label": "27.0" }  // model_id は「一覧にない」なら null
// A-05（配列）, A-06 返る値 ReferenceShoeResponse
{ "reference_shoe_id": 5, "brand_id": 2, "brand_name": "adidas", "model_id": 31, "model_name": "Samba OG", "size_label": "27.0" }
```
- A-04 では `foot_length` と `foot_width` の両方が必須。A-03 で未登録のときは、404 ではなく 200 で `{ "foot_length": null, "foot_width": null }` を返す（会員登録の直後や、S-09 へ戻すかの判断に使う）
- 普段の靴は今は1人1足（03 の S-09）。足りているかは画面で確かめ、A-06 は件数を制限しない
- 普段の靴のブランドは adidas・NIKE・asics・New Balance だけ（A-11 は登山のブランドも返すので、画面で絞る）。モデルの一覧は A-12（`/brands/{id}/models`）を使う
- A-06: `model_id` を送ったら、そのモデルが `brand_id` のブランドのものかを確かめる（違えば 400 `VALIDATION_ERROR`）。size_cm は、そのモデル独自のサイズ表があればそれ、なければブランド共通の表から写す（04 の reference_shoes）

### A-11〜A-14 マスタ（どれも配列で返す）
```json
// A-11 BrandResponse
{ "brand_id": 2, "name": "adidas" }
// A-12 BrandModelResponse
{ "model_id": 10, "name": "登山靴モデルA", "model_code": "ABC-123", "purpose_ids": [2, 6] }
// A-13 PurposeResponse
{ "purpose_id": 2, "name": "登山" }
// A-14 ConditionRankResponse
{ "condition_rank": "A", "description": "未決" }
```
- A-12 の `purpose_ids` は配列（1つのモデルに用途が複数あってよい。04 の model_purposes）

### A-21 モデルの検索
`GET /models/search?keyword=モデルA&purpose_id=1&condition=A,B&price_max=15000&fit=true&sort=price_asc&page=1`

| パラメータ | 必須 | 説明 |
|---|---|---|
| keyword | 任意 | モデル名・ブランド名・型番で検索 |
| purpose_id | 任意 | 用途 |
| condition | 任意 | 状態ランク A〜D（複数可） |
| brand_id | 任意 | ブランド |
| price_min / price_max | 任意 | 価格帯 |
| fit | 任意 | true なら自分の足に合うサイズの出品があるモデルだけ（初期値 true）。**ゲストと足の情報が未登録の人は、true でも絞り込まない**（レスポンスの `fit_applied` が false になる） |
| sort | 任意 | price_asc（安い順）／ newest（新着順） |

レスポンス（200）:
```json
{
  "total": 12,
  "fit_applied": true,
  "items": [
    {
      "model_id": 10,
      "brand_name": "ブランドA",
      "model_name": "登山靴モデルA",
      "image_url": "https://...",
      "purpose_names": ["登山", "キャンプ"],
      "min_price": 9000,
      "listing_count": 3
    }
  ],
  "other_listings": [
    {
      "listing_id": 600,
      "brand_name": "ブランドB",
      "model_name": "古い登山靴",
      "purpose_names": ["登山"],
      "size_label": "26.5",
      "condition_rank": "C",
      "price": 5000,
      "thumbnail_url": "https://..."
    }
  ]
}
```
- `purpose_id` で絞るときは、そのモデルの用途のどれか1つが合えば出す
- `image_url` は `null` のことがある（04 の shoe_models）。フロントは仮の画像を出す（A-22 も同じ）
- 「合うサイズ」の判定: ログイン中の人の足長（foot_profiles.foot_length）が、出品のサイズの行（size_charts。モデル独自の表があればそれ、なければブランド共通の表）の foot_length_min〜foot_length_max に入っていれば合う
- `fit_applied`: 実際に「サイズに合う」で絞り込んだら true。`fit=false` を送ったとき、またはゲスト・足の情報が未登録の人のときは false。フロントは false で `fit=true` のとき、「ログインして足の情報を登録すると、合う靴だけを表示できます」と案内する（02 の OPEN-06）
- `other_listings`: 「その他」の出品（モデルなし）を、モデルのカードとは別の欄に出すための一覧（03 の S-02）
  - **`fit_applied` が true のときは空の配列**（cm に直せず、合うか分からないため。03 の OPEN-S2）
  - ほかの条件は同じように効く: `keyword` は other_brand_name・other_model_name、`purpose_id` は other_purpose_id、`condition`・`price_min`/`price_max` はそのまま。`brand_id` を指定したときは空
  - 出品中（on_sale）だけ。`sort` の順に最大20件。ページ分けはしない（`total` にも数えない）
  - `brand_name`・`model_name` は other_brand_name・other_model_name の値

### A-22 モデル詳細
`GET /models/10`

レスポンス（200）:
```json
{
  "model_id": 10,
  "brand_name": "ブランドA",
  "model_name": "登山靴モデルA",
  "model_code": "ABC-123",
  "is_wide": false,
  "purpose_names": ["登山", "キャンプ"],
  "image_url": "https://...",
  "my_fit_size": "26.5",
  "size_chart": [
    { "size_label": "26.0", "size_cm": 26.0, "foot_length_min": 25.5, "foot_length_max": 25.9 },
    { "size_label": "26.5", "size_cm": 26.5, "foot_length_min": 26.0, "foot_length_max": 26.4 }
  ],
  "listings": [
    { "listing_id": 500, "size_label": "26.5", "size_cm": 26.5, "condition_rank": "B", "price": 9000, "thumbnail_url": "https://..." }
  ]
}
```
- `my_fit_size` はログインして足の情報がある場合だけ値が入る（それ以外は null）
- `listings` には、**全部のサイズの、出品中（on_sale）の出品だけ**を入れる（売れた・削除した出品は入れない）。安い順で返す
  - フロントは `size_label === my_fit_size` の出品を「合うサイズの出品」、それ以外を「他のサイズの出品」に分ける（03 の S-03）
- フィット報告の集計（F-19、Could）は今は返さない。作るときに、A-22 に項目を足すか別の API にするかを決める（選択肢は 1.6 の5段階）
- `size_cm` は「その他」の出品では `null`。値はメーカーのサイズ表の cm の数字（04 の size_charts）
- `size_chart` の各行にも `size_cm` を入れる

### A-23 出品詳細
`GET /listings/500` → `ListingDetailResponse`
```json
{
  "listing_id": 500,
  "model_id": 10,
  "brand_name": "ブランドA",
  "model_name": "登山靴モデルA",
  "purpose_names": ["登山", "キャンプ"],
  "size_label": "26.5",
  "size_cm": 26.5,
  "foot_length_min": 26.0,
  "foot_length_max": 26.4,
  "is_my_fit": true,
  "condition_rank": "B",
  "price": 9000,
  "purchase_year": 2023,
  "item_name": "Samba OG ホワイト/ブラック",
  "color": "ホワイト/ブラック",
  "description": null,
  "is_model_verified": true,
  "status": "on_sale",
  "seller_nickname": "たろう",
  "is_mine": false,
  "images": [
    { "url": "https://.../1.jpg", "kind": "normal" },
    { "url": "https://.../tag.jpg", "kind": "size_tag" }
  ]
}
```
- 「その他」の出品は `model_id`・`size_cm`・`foot_length_min`・`foot_length_max`・`is_my_fit` が `null`。ブランド名などは `other_*` の値を入れる
- `is_my_fit` は、ゲストと足の情報が未登録の人も `null`。`is_mine` はゲストなら `false`
- 削除した（deleted）出品も、404 にせず `"status": "deleted"` を付けてそのまま返す（売れた出品も `"sold"` で返す）。購入できるのは `on_sale` のときだけ（A-41 では削除済みは 404）
- `purpose_names` は、「その他」の出品では選んだ用途1つだけの配列
- `item_name`・`color`（null 可）、`is_model_verified`（A-37 で足した未確認のモデルなら false。「その他」は null）は 2026-12-11 に追加。S-04 は false のとき「未確認のモデル」のタグを出す

### A-31 画像のアップロード / A-32 サイズタグの読み取り
```json
// A-31 返る値 ImageUploadResponse
{ "url": "https://storage.googleapis.com/<バケット名>/listings/xxxx.jpg" }
// A-32 送る値 TagRecognitionRequest
{ "image_url": "https://.../tag.jpg" }
// A-32 返る値 TagRecognitionResponse（分からないものは null）。2026-12-11 に項目を足した
{
  "brand_id": 2, "brand_name": "adidas",
  "model_id": null, "model_name": "Samba OG", "model_code": "KJ8900",
  "color": "ホワイト/ブラック", "size_label": "26.5"
}
// A-37 送る値 ModelCreateRequest
{ "brand_id": 2, "name": "Samba OG", "model_code": "KJ8900" }  // model_code は null 可
// A-37 返る値 ModelCreateResponse
{ "model_id": 60, "brand_id": 2, "name": "Samba OG", "model_code": "KJ8900", "is_verified": false }
```
- A-32 の流れ: 写真の URL を OpenAI に渡し、ブランド名・モデル名・型番・色・サイズ（cm）を読ませる → ブランド名で brands を探す（大文字・小文字は区別しない）→ ブランドがあれば、型番、なければモデル名で shoe_models を探す
  - 見つかれば `brand_id`・`model_id` に入れる。見つからなければ null にし、読んだ文字は `brand_name`・`model_name`・`model_code` に入れて返す（画面が「新しいモデルとして登録する」に使う）
  - `size_label` は cm の数字で小数第1位まで（例: "26.5"）。US・UK のサイズしか読めなければ null
  - 読み取れなかったときも 200 で全部 null を返す。OpenAI が使えないときは 503 `AI_UNAVAILABLE`
  - 2026-12-12: 作るのは back 2.4b（`ai.py`）。送る URL の決まり・時間切れは 1.2
- A-37: 同じブランドに同じ名前（大文字・小文字は区別しない）のモデルがすでにあれば、足さずにそのモデルを 200 で返す。新しく足したときは 201。`is_verified` は false、用途は「7 街歩き」（04 の shoe_models）
  - `name` は 1〜200 文字、`model_code` は 50 文字まで。`brand_id` がなければ 404 `NOT_FOUND`
- A-31: 送れるのは **JPEG・PNG、1枚 10MB まで**。それ以外は 400 `VALIDATION_ERROR`。1回に1枚。保存先は Cloud Storage（06 の4章）で、返す URL はそのままブラウザで開ける
- ~~A-32 は最初の1周では作らない~~ → 2周目（2026-12-11）で作る（F-20 を Must にした）

### A-33 予測価格
`POST /listings/price-prediction`

リクエスト:
```json
{ "model_id": 10, "size_label": "26.5", "condition_rank": "B",
  "item_name": "Samba OG ホワイト/ブラック", "color": "ホワイト/ブラック" }
```
- `item_name`・`color` は 2026-12-11 に追加。どちらも null 可（入れていなければ null）
レスポンス（200）:
```json
{ "predicted_price": 9500 }
```
- F-16（Should）を作るときは、`{ "quick_sale_price": 8500, "high_price": 11000 }` のように目的別の価格を追加する
- 予測に使う入力項目は、ML の設計（07）で見直す
- **2026-12-12 から: 学習したモデル（教師あり、ML-01）で計算する**。手順は 07b の6章、渡すファイルは `hackathon-data/ml/deliver/a33/`（07 の H-2）。back 2.4 はファイルを写して使い、中身を書き換えない
  - 使う値: `model_id` から shoe_models の `model_code`・`retail_price_jpy` と brands の `name`、送られた `condition_rank`・`item_name`・`color`。`size_label` は今のモデルでは使わない（送る値の形は変えない）
  - **どの入力が null でもエラーにしない**（「その他」・定価なし・商品名なしでも予測価格を返す）。`condition_rank` が A〜D 以外なら 400 `VALIDATION_ERROR`（今と同じ）
- ~~最初の1周の計算（仮）~~（2026-12-12 まで。上の学習したモデルに入れ替えた）:
  - 基準の価格 = 同じモデルの出品（on_sale と sold）の価格の中央値。出品がない・「その他」（`model_id` が null）のときは 10000 円
  - 予測価格 = 基準の価格 × 状態の係数（A 1.2 ／ B 1.0 ／ C 0.8 ／ D 0.6）を、100 円単位に丸める
  - 係数と 10000 円は仮の値。教師あり学習（ML-01、Must）は 07 を作ってから入れる

### A-34 出品する
`POST /listings`

リクエスト:
```json
{
  "model_id": 10,
  "size_label": "26.5",
  "condition_rank": "B",
  "price": 9000,
  "predicted_price": 9500,
  "purchase_year": 2023,
  "description": "2シーズン使用しました",
  "item_name": "Samba OG ホワイト/ブラック",
  "color": "ホワイト/ブラック",
  "image_urls": ["https://.../1.jpg", "https://.../2.jpg", "https://.../3.jpg"],
  "size_tag_image_url": "https://.../tag.jpg"
}
```
- 「その他」の場合は `model_id` の代わりに `other_brand_name`・`other_model_name`・`other_purpose_id` を送る
- 必須: `model_id`（「その他」なら `other_*` の3つ）・`size_label`・`condition_rank`・`price`・`purchase_year`・`image_urls`・`size_tag_image_url`。足りなければ 400 `VALIDATION_ERROR`
- `image_urls` はサイズタグ以外の写真で **3〜9枚**（サイズタグと合わせて10枚まで）。範囲外なら 400 `VALIDATION_ERROR`
- `purchase_year` は西暦の整数（例: 2023）
- 文字の長さの上限（DB の列に合わせる。超えたら 400 `VALIDATION_ERROR`。500 にしない）:

| 項目 | 上限 |
|---|---|
| `other_brand_name` | 1〜100 文字 |
| `other_model_name` | 1〜200 文字 |
| `size_label` | 20 文字（「その他」のときだけ自由入力。モデルがあるときはサイズ表の値から選ぶ） |
| `image_urls` の各 URL・`size_tag_image_url` | 1000 文字（A-31 が返した URL をそのまま送る） |
| `description` | 上限なし |
| `item_name` | 200 文字（任意。2026-12-11 に追加） |
| `color` | 50 文字（任意。2026-12-11 に追加） |
- `condition_rank` は、画面で最後に選ばれている値を送る（A-38 の判定を最初に入れ、売り手が直したもの。2026-12-12）

レスポンス（201）:
```json
{ "listing_id": 500 }
```

### A-35 出品を編集する
`ListingUpdateRequest` は A-34 と同じ項目から `predicted_price` を除いたもの（出品時に表示した予測価格を残すため）。一部だけでなく**全項目を送る**。

- A-35・A-36 は、出品の `status` が `on_sale` のときだけできる。`sold` なら 409 `LISTING_SOLD_OUT`、`deleted` なら 404 `NOT_FOUND`。自分の出品でなければ 403 `FORBIDDEN`

### A-38 状態の判定（2026-12-12）
`POST /listings/condition-prediction`（back 2.4b、OpenAI）

```json
// 送る値 ConditionPredictionRequest（A-31 で送った履き口の写真の URL）
{ "image_url": "https://storage.googleapis.com/<バケット名>/listings/xxxx.jpg" }
// 返る値 ConditionPredictionResponse（200）
{ "level": 2, "condition_rank": "B", "reason": "毛玉があるが、表地は破れていない" }
// 履き口が写っていない・判定できないとき（200。エラーにしない）
{ "level": null, "condition_rank": null, "reason": "履き口が写っていません" }
```
- `level` は履き口の 4 段階（1 良好 ／ 2 毛玉・毛羽立ち ／ 3 表地の破れ ／ 4 スポンジが見える。07a）。`condition_rank` は 07 の H-1 の対応（**1→A・2→B・3→C・4→D**）
- `reason` は日本語で 100 文字まで（画面に「AI の判定: B（理由）」と出す）
  - 判定の文では「100 文字以内」と頼む（07a）。それでも **100 文字を超えて返ってきたら、back が先頭 99 文字＋「…」に切る**（エラーにしない。2026-12-12）。理由が空・なしのときは空の文字列 `""` にする（null にしない）
- OpenAI に渡す判定のしかたの文・モデル名・温度は、②b-1 が `hackathon-data/ml/deliver/a38/` に置いたものをそのまま使う（back は文を書き換えない。直すときは ②b-1 に頼む）
- 判定の結果は DB に保存しない（出品の `condition_rank` には、売り手が最後に選んだ値が A-34 で入る）
- エラー: `image_url` がこのアプリのバケットの URL でない → 400 `VALIDATION_ERROR`（1.2）。OpenAI が使えない・20 秒で返らない → 503 `AI_UNAVAILABLE`

### A-61 あなたへのおすすめ
`GET /recommendations`（2026-12-11 に追加。back 2.7）

レスポンス（200）:
```json
{
  "cluster_id": 1,
  "cluster_name": "Samba・Gazelle 系",
  "items": [
    { "listing_id": 510, "model_id": 12, "brand_name": "adidas", "model_name": "Handball Spezial",
      "size_label": "26.5", "condition_rank": "B", "price": 8000, "thumbnail_url": "https://...", "is_my_fit": true }
  ]
}
```
- グループの決め方は 04 の model_cluster_weights。普段の靴のモデルがない・グループがないときは `{ "cluster_id": null, "cluster_name": null, "items": [] }`（エラーにしない）
- `items`: そのグループで重みのあるモデルの、**出品中（on_sale）の出品**。自分の出品は入れない。**普段の靴と同じモデルも入れない**（もう持っているため）
  - 並び順: `is_my_fit` が true のもの（足の情報があり、合うサイズ）を先に → モデルの weight の大きい順 → 新しい順
  - 最大 12 件。ページ分けしない
- `is_my_fit` の判定は A-21 の「合うサイズ」と同じ。足の情報がなければ false

### A-41 購入する
`POST /listings/500/purchase`（リクエストの本文なし）

レスポンス（201）:
```json
{ "order_id": 900, "status": "purchased" }
```

| エラー | 場合 |
|---|---|
| 400 | 自分の出品を買おうとした |
| 404 | 出品が存在しない・削除済み |
| 409 | すでに売り切れ（同時に購入され、負けた場合も） |

処理の中身（04 の設計のポイント 1）:
1. トランザクションを始める
2. listings の status が on_sale のときだけ sold に変える
3. orders に1行入れる（listing_id は UNIQUE）
4. どちらかが失敗したら全部取り消して 409 を返す

### A-42〜A-44 取引
3つとも `OrderDetailResponse` を返す（ボタンを押した後、画面をそのまま更新できるようにするため）。A-43 と A-44 は、リクエストの本文なし。
```json
{
  "order_id": 900,
  "listing_id": 500,
  "my_role": "buyer",
  "status": "shipped",
  "brand_name": "ブランドA",
  "model_name": "登山靴モデルA",
  "size_label": "26.5",
  "condition_rank": "B",
  "price": 9000,
  "thumbnail_url": "https://...",
  "purchased_at": "2026-12-02T09:30:00Z",
  "shipped_at": "2026-12-03T01:00:00Z",
  "delivered_at": null,
  "fit_report": null
}
```
- `fit_report` は、報告済みなら `FitReportResponse` が入る

### A-45 フィット報告
`POST /orders/900/fit-report`

リクエスト:
```json
{ "length_fit": "just", "width_fit": "slightly_small" }
```
- 選択肢は5段階（1.6）。長さ・幅の両方が必須。違う値は 400 `VALIDATION_ERROR`
- 報告は**スキップできる**（必須ではない）。取引は A-44「受け取った」で終わり、報告は到着済みの後ならいつでも1回だけ送れる（02 の OPEN-09）
- 報告時の足の寸法は、バックエンドが foot_profiles から写して保存する（フロントから送らない）

| エラー | 場合 |
|---|---|
| 403 | 買い手以外が報告しようとした |
| 409 | まだ到着済みになっていない・すでに報告済み |

レスポンス（201）`FitReportResponse`:
```json
{ "length_fit": "just", "width_fit": "slightly_small" }
```

### A-51 / A-52 マイページ
```json
// A-51 MyListingsResponse
{ "total": 1, "items": [
  { "listing_id": 500, "brand_name": "ブランドA", "model_name": "登山靴モデルA", "size_label": "26.5", "price": 9000,
    "thumbnail_url": "https://...", "status": "sold", "order_id": 900, "order_status": "shipped" } ] }
// A-52 MyOrdersResponse
{ "total": 1, "items": [
  { "order_id": 900, "brand_name": "ブランドA", "model_name": "登山靴モデルA", "size_label": "26.5", "price": 9000,
    "thumbnail_url": "https://...", "order_status": "shipped", "purchased_at": "2026-12-02T09:30:00Z" } ] }
```
- A-51 の `order_id` と `order_status` は、売れていなければ `null`
- A-51 は `status` を指定しなければ、**出品中（on_sale）と売れた（sold）の両方**を返す。削除した（deleted）出品は返さない。新しい順
- A-52 は新しい順（`purchased_at` の新しいほうから）
- どちらも 1.4 のとおり `?page=1&per_page=20` で分けて取る

### 書き方の見本（A-41）
フロント `src/api/orders.ts`:
```ts
import { apiFetch } from "./client";

export type PurchaseResponse = { order_id: number; status: string };

export function purchaseListing(listingId: number) {
  return apiFetch<PurchaseResponse>(`/listings/${listingId}/purchase`, { method: "POST" });
}
```
バック `api/routers/orders.py`（処理の中身は services に書く）:
```python
@router.post("/listings/{listing_id}/purchase", response_model=PurchaseResponse, status_code=201)
async def purchase_listing(
    listing_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PurchaseResponse:
    ...
```

## 4. 未決事項

このファイルだけの未決事項はなし。

ほかの資料の未決事項で、ここの形が変わるもの: 02b（状態のスコア）

## 5. 決定ログ

| 日付 | 決定事項 | 理由 |
|---|---|---|
| 2026-11-29 | バックエンドは Python、フロントは React、AI API は Gemini API | 課題の指定 |
| 2026-11-29 | Gemini API はバックエンドからだけ呼ぶ | API キーを外部に漏らさないため |
| 2026-11-29 | 購入時の売り切れは 409 で返す | 同時購入で負けた場合も含め、フロントが「売り切れ」と表示できるようにするため |
| 2026-12-02 | 例の靴を登山の仮の名前に変え、状態ランクを A〜D にする。URL や値の形は変えていない | 02・04 の変更に合わせるため |
| 2026-12-02 | フロントとバックの関数名・型の名前・ファイル名・エラーコードを決めた（1.5〜1.8、2.8）。Keigo が確認済み | 別々のチャットで作っても、つなぐときに名前と形がずれないようにするため |
| 2026-12-02 | 詳細がなかった API の送る値・返る値を足した（3章）。Keigo が確認済み | 同上 |
| 2026-12-02 | JSON の項目名は、フロントでも snake_case のまま使う | 変換する処理が要らず、バックと見比べやすいため |
| 2026-12-02 | 足の情報が未登録のとき、A-03 は 200 で値を `null` にして返す（OPEN-API1） | 未登録は異常ではなく、フロントの処理が簡単になるため |
| 2026-12-05 | 出品の一覧と出品詳細に `size_cm` を足した。`size_cm` はバックが計算するので、A-34 では送らない | 04 の OPEN-D7 の決定に合わせるため |
| 2026-12-06 | エラーコードに 405 `METHOD_NOT_ALLOWED` を足した。`VALIDATION_ERROR` の message に項目名を入れる | どのエラーも 1.3 の形にそろえるため。項目名があるとフロントの作業で原因が分かりやすいため（back 共通の提案） |
| 2026-12-06 | フロントの中だけで使う code（`NETWORK_ERROR`・`UNKNOWN_ERROR`）と、`apiFetch` の URL の作り方（`/api/v1` を付ける）を 1.8 に書いた | 1.3 の形でない返事も、フロントで同じように扱えるようにするため（front 共通の提案） |
| 2026-12-06 | バックの `/api/v1` は main.py でまとめて付ける | 各チャットの router での書き忘れや二重付けを防ぐため（back 共通の提案） |
| 2026-12-06 | A-12 は、ないブランドの ID なら 404 `NOT_FOUND`。モデルが0件なら空の配列 | 「ブランドがない」と「モデルがない」をフロントで見分けられるようにするため（back 2.2 の提案） |
| 2026-12-07 | `HelloCheck` がなくなったので、1.8 から「`/hello` はフロントから `/api/v1` を付けずに呼ぶ」を消した。バックの `/hello` は動作確認用に残す | フロントはもう `/hello` を呼ばないため（front 共通の報告）。`/hello` は、本番が動いているかを手軽に確かめるのに使っているため |
| 2026-12-07 | `foot_width` を `normal`／`wide` に決めた。A-12 の `purpose_ids`、A-21〜A-23 の `purpose_names` を配列にした。A-23・A-34 に `purchase_year` を足し、A-34 の必須項目と写真の枚数を書いた。A-35・A-36 は売れた出品なら 409 `LISTING_SOLD_OUT`。A-22 の `size_chart` に `size_cm` を足した | 02・03・04 の決定（OPEN-03・04・07、S5、D9・D10・D12）に合わせるため |
| 2026-12-07 | 1.1 に、トークンと会員の状態ごとの扱い（`get_current_user`・`get_optional_user`）を書いた。A-01 の `nickname` は 1〜50 文字 | back 共通の提案（2-3）。users の nickname の列が 50 文字のため。A-01 の前の人は、既にある 403 `USER_NOT_REGISTERED` を使う |
| 2026-12-08 | A-21・A-22 の `image_url`（モデルの画像）は `null` のことがあると書いた | 04 で shoe_models.image_url を NULL 可にしたため |
| 2026-12-08 | 例の表記サイズを EU（42.5）から cm（26.5）に直した | 04 で size_label を全ブランド cm にしたため |
| 2026-12-08 | A-34（A-35 も同じ）の文字の長さの上限を書いた | back 共通がテーブルを作ったときの列の長さに合わせ、長すぎる入力が 500 にならないようにするため |
| 2026-12-08 | A-21: ゲスト・足の情報が未登録の人は fit=true でも絞り込まず `fit_applied` で知らせる。「その他」の出品を `other_listings` で別に返す（fit が効いているときは空）。合うサイズの判定の仕方を書いた | Keigo の決定（02 の OPEN-06、03 の OPEN-S1・S2） |
| 2026-12-08 | A-22 の listings は全サイズの出品中（on_sale）だけ、安い順と書いた。フィット報告の集計（F-19）は今は返さない | front S-03 の提案。S-03 の「他のサイズも見る」のため。F-19 は Could で、フィット報告の選択肢（OPEN-09）も未決のため |
| 2026-12-08 | A-23 は削除した出品も 404 にせず `status: "deleted"` で返す | Keigo の決定（back 2.3 の提案）。マイページや取引の履歴から開いたときにも、出品の中身を見られるようにするため |
| 2026-12-08 | A-31 の写真の決まり（JPEG・PNG、10MB まで）を書いた。A-32 は最初の1周では作らない。A-33 の最初の1周の計算（中央値 × 状態の係数、仮）を書いた | Keigo の決定（設計相談のおすすめどおり）。出品の1周を先に通すため |
| 2026-12-09 | フィット報告の `length_fit`・`width_fit` を5段階に決めた。報告はスキップできる（A-45） | Keigo の決定（02 の OPEN-09） |
| 2026-12-09 | A-51 の初期の絞り込み（on_sale と sold、deleted は返さない）と、A-51・A-52 の並び順を書いた | front S-10 を始めるにあたり、書かれていなかったところを埋めた |
| 2026-12-09 | A-05・A-06: 普段の靴に `model_id`（null 可）・`model_name` を足した。普段の靴のブランドに asics・New Balance を足した。A-13 は「7 街歩き」も返す（URL は変えていない） | 02・04 の変更に合わせるため |
| 2026-12-11 | AI API を OpenAI に変えた。A-32 を作ることにし、返す値に brand_name・model_name・model_code・color を足した（S-09 でも使う）。A-37（新しいモデルを足す）・A-61（おすすめ）を足した。A-33・A-34・A-35 に item_name・color を足した。エラー `AI_UNAVAILABLE` を足した | Keigo の決定（02） |
| 2026-12-12 | A-38（履き口の写真から状態を判定、OpenAI）を足した。A-32・A-38 を 2.4b（`ai.py`、back 2.4b）に分け、フロントの `ai.ts` は front 共通が作る。AI に送る写真はこのアプリのバケットの URL だけ、20 秒で 503。A-33 を学習したモデル（07b 6章）に入れ替えた。A-61 のフロントのファイルを `recommendations.ts` にした | Keigo の決定（02 の F-17）。AI の2つを1チャットにまとめ、出品（2.4）と並行して作れるようにするため |
| 2026-12-12 | A-38: OpenAI の reason が 100 文字を超えたら、back が先頭 99 文字＋「…」に切る。空・なしなら "" | AI は頼んだ長さを守らないことがある。画面の表示がくずれないよう、決まった長さを back で保証するため |

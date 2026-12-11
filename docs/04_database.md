# 04. データ設計

> ステータス: ドラフト（v0.2）
> 最終更新: 2026-12-12 01:33
> 関連: [02_requirements.md](02_requirements.md), [03_screens.md](03_screens.md)

## 0. データ設計の基本（用語）

| 用語 | 意味 | 例 |
|---|---|---|
| テーブル | データを入れる表。名詞ごとに1つ作る | users（会員）、listings（出品） |
| 主キー（PK） | 行を1つに特定する番号 | `id` |
| 外部キー（FK） | 他のテーブルの行を指す番号 | `listings.seller_id` → `users.id` |
| 1対多 | 1つの行に、相手の行が複数ひもづく | 1人の会員が、複数の出品を持つ |
| 正規化 | 同じ情報を何か所にも書かず、1か所にまとめること | ブランド名は brands にだけ書き、他のテーブルは id で指す |
| NULL | 値がないこと | 「その他」の出品は model_id が NULL |
| ビュー | 複数のテーブルを組み合わせた「見え方」。データは持たず、元のテーブルから毎回計算する | price_evaluations |

方針:
- DB は **MySQL**（Cloud SQL for MySQL）
- 認証は **Firebase Authentication**。パスワードは自分の DB に持たない
- **画像そのものは DB に入れない**。Cloud Storage などに保存し、DB には URL だけを入れる
- **変わりにくい情報（マスタ）と、日々増える情報（取引データ）を分ける**

## 1. テーブルの一覧

| 区分 | テーブル | 内容 | 関連する機能 | 関連する画面 |
|---|---|---|---|---|
| 会員 | users | 会員 | F-01, F-02 | S-07, S-08 |
| 会員 | foot_profiles | 足の情報（1人1件） | F-03 | S-09 |
| 会員 | reference_shoes | 普段履いている靴 | F-03 | S-09 |
| マスタ | brands | ブランド（6つの用途の靴・普段の靴の両方） | — | — |
| マスタ | shoe_models | 靴のモデル（商品マスタ） | — | S-03, S-12 |
| マスタ | model_purposes | モデルと用途を結ぶ（1つのモデルに用途が複数あってよい） | F-05 | S-02, S-03 |
| マスタ | size_charts | サイズ表（表記サイズ ⇔ 足長）。ブランド共通とモデル独自の両方 | F-06, F-07 | S-03 |
| マスタ | purposes | 用途の選択肢 | F-05 | S-01, S-02 |
| マスタ | condition_ranks | 状態ランク（A〜D）と定義 | F-05 | S-01, S-13 |
| 取引 | listings | 出品 | F-09, F-11 | S-04, S-13 |
| 取引 | listing_images | 出品の写真（サイズタグの写真を含む） | F-09 | S-04, S-12 |
| 取引 | orders | 購入と取引の状態 | F-08, F-13 | S-05, S-11 |
| 取引 | fit_reports | フィット報告 | F-14 | S-11 |
| ビュー | price_evaluations | 予測価格・売れた価格・出品期間のまとめ（評価・発表用） | F-10 | — |

## 2. ER 図

```mermaid
erDiagram
    users ||--o| foot_profiles : "持つ"
    users ||--o{ reference_shoes : "登録する"
    users ||--o{ listings : "出品する"
    users ||--o{ orders : "購入する"

    brands ||--o{ shoe_models : "持つ"
    brands ||--o{ size_charts : "持つ"
    brands ||--o{ reference_shoes : ""
    shoe_models ||--o{ size_charts : "独自の表"
    shoe_models ||--o{ listings : "出品される"
    shoe_models ||--o{ model_purposes : "用途を持つ"
    purposes ||--o{ model_purposes : "分類する"
    condition_ranks ||--o{ listings : "評価する"

    listings ||--|{ listing_images : "4〜10枚"
    listings ||--o| orders : "売れたら1件"
    orders ||--o| fit_reports : "到着後に1件"
```

## 3. テーブルの詳細

### users（会員）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| firebase_uid | 文字列（128）UNIQUE | Firebase Authentication の会員 ID。ログイン中の人がどの会員かを、これで特定する |
| email | 文字列（255） | Firebase 側にもあるが、表示用に写しを持つ |
| nickname | 文字列（50） | 1〜50 文字（05 の A-01） |
| created_at | 日時 | |

### foot_profiles（足の情報）
| 列 | 型 | 説明 |
|---|---|---|
| user_id | 整数 PK・FK → users | 1人1件 |
| foot_length | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | 足長 |
| foot_width | 文字列 | `normal`（普通）／ `wide`（幅広） |
| updated_at | 日時 | |

### reference_shoes（普段履いている靴）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| user_id | 整数 FK → users | 今は**1人1足**（画面で1足に限る）。表は1対多のままにして、後で複数にできるようにしておく |
| brand_id | 整数 FK → brands | adidas・NIKE・asics・New Balance の4つに対応する |
| model_id | 整数 FK → shoe_models・NULL 可 | 普段の靴のモデル。画面で「一覧にない」を選んだら NULL（2026-12-09 に追加） |
| size_label | 文字列 | 表記サイズ（タグのとおり） |
| size_cm | 小数（cm、小数第1位まで。例: DECIMAL(4,1)）・NULL 可 | size_label を cm に直した値。size_charts の size_cm をそのまま写す（**model_id があってそのモデル独自の表があればそれ、なければブランド共通の表**）。サイズ表にないときは NULL |

### brands（ブランド）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| name | 文字列 UNIQUE | 登山: Caravan, mont-bell, Salomon ／ 街歩き（普段の靴にも使う）: adidas, NIKE, asics, New Balance |

### shoe_models（靴のモデル）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| brand_id | 整数 FK → brands | |
| name | 文字列 | 例: 登山靴モデルA |
| model_code | 文字列 | 型番（例: ABC-123）。タグの読み取り（F-20）の照合に使う |
| is_wide | 真偽 | ワイド版かどうか |
| image_url | 文字列・NULL 可 | モデルの画像。NULL なら画面は仮の画像を出す。**街歩きの 36 モデルは、バケットの `models/` に入れた画像の URL を入れる**（`https://storage.googleapis.com/<バケット名>/models/<ブランド>_<型番>.jpg`。ブランドは小文字・空白なし: `adidas`・`nike`・`asics`・`newbalance`。back 共通が手順ファイルで入れる。2026-12-12） |
| retail_price_jpy | 整数・NULL 可 | **日本の定価（円、税込み）**。予測価格（A-33、07）に使う。分からないモデル・A-37 で足したモデルは NULL（2026-12-11 に追加） |
| is_verified | 真偽 | 確かめたモデルなら true。**A-37（タグの読み取りから出品者が足した）モデルは false**（「未確認」）。初期データ（CSV）で入れたものは true（2026-12-11 に追加） |

- A-37 で足したモデル: 用途は「7 街歩き」を1つ入れる（model_purposes）。サイズ表はブランド共通の表を使う。model_code はタグから読めなければ NULL（**model_code は NULL 可にする**）

### model_purposes（モデルと用途を結ぶ）
| 列 | 型 | 説明 |
|---|---|---|
| model_id | 整数 PK・FK → shoe_models | |
| purpose_id | 整数 PK・FK → purposes | 2つの列の組み合わせで主キー（同じ組を2回入れない） |

- 例: 登山にもキャンプにも使えるモデルは、(10, 2) と (10, 6) の2行
- shoe_models にあった purpose_id の列は、この表に置き換える

### size_charts（サイズ表 ＝ ブランド別・モデル別の補正表）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| brand_id | 整数 FK → brands | |
| model_id | 整数 FK → shoe_models・NULL 可 | NULL ならブランド共通の表。値があればそのモデル独自の表 |
| size_label | 文字列 | 表記サイズ（タグのとおり） |
| foot_length_min | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | 例: 26.5 |
| foot_length_max | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | 例: 26.8 |
| size_cm | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | **メーカーのサイズ表に書かれている cm の数字をそのまま入れる**。listings・reference_shoes の size_cm はここから写す |

- 「サイズに合う」の判定（F-06）は、**モデル独自の表があればそれを使い、なければブランド共通の表を使う**
- 普段の靴（adidas など）の表もここに入れる

### purposes（用途）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | **1〜7 に固定**（下の初期データの順） |
| name | 文字列 | ビンディング（自転車）／登山／ゴルフ／ウインタースポーツ／マリン／キャンプ／街歩き。2階層目は未決（02 の OPEN-11） |

### condition_ranks（状態ランク）
| 列 | 型 | 説明 |
|---|---|---|
| rank | 文字列 PK | A / B / C / D |
| description | 文字列 | 定義は未決（02 の OPEN-02） |
| sort_order | 整数 | 並び替え用 |

### listings（出品）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| seller_id | 整数 FK → users | |
| model_id | 整数 FK → shoe_models・NULL 可 | 「その他」の出品は NULL |
| other_brand_name | 文字列（100）・NULL 可 | 「その他」のときだけ入れる |
| other_model_name | 文字列（200）・NULL 可 | 「その他」のときだけ入れる |
| other_purpose_id | 整数 FK → purposes・NULL 可 | 「その他」のときだけ入れる。用途は1つ選ぶ |
| size_label | 文字列 | 表記サイズ。size_charts の size_label から選ぶ（cm の数字。例: "26.5"） |
| size_cm | 小数（cm、小数第1位まで。例: DECIMAL(4,1)）・NULL 可 | 出品時にサイズ表の size_cm を写して入れる。「その他」の出品は NULL |
| condition_rank | 文字列 FK → condition_ranks | 写真から AI が採点する（02b）。最初の1周は売り手が選ぶ |
| item_name | 文字列（200）・NULL 可 | 商品名（例:「Samba OG ホワイト/ブラック」）。任意。予測価格に使う（2026-12-11 に追加） |
| color | 文字列（50）・NULL 可 | 色（例:「ホワイト/ブラック」）。任意。タグの読み取り（A-32）の値を初めに入れる。予測価格に使う（2026-12-11 に追加） |
| price | 整数 | 出品価格（円）。編集で変わる |
| purchase_year | 整数 | 購入年度。売り手がその靴を買った年（西暦。例: 2023）。必須 |
| predicted_price | 整数・NULL 可 | 出品時に表示した予測価格 |
| description | 長い文字列（Text）・NULL 可 | 任意。長さの上限なし |
| status | 文字列 | on_sale（出品中）／ sold（売れた）／ deleted（削除）。**sold になった出品は編集・削除できない** |
| created_at / updated_at | 日時 | created_at が出品を始めた日時 |

### listing_images（出品の写真）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| listing_id | 整数 FK → listings | |
| url | 文字列 | Cloud Storage などの URL |
| kind | 文字列 | normal（通常）／ size_tag（サイズタグ）。1つの出品に size_tag が1枚、normal が3〜9枚（全部で10枚まで） |
| sort_order | 整数 | 表示の順番 |

### orders（購入と取引）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| listing_id | 整数 FK → listings **UNIQUE** | 1つの出品に購入は1件だけ。**二重購入を DB の仕組みで防ぐ** |
| buyer_id | 整数 FK → users | |
| price | 整数 | 売れた価格（後で出品価格が変わっても残る） |
| status | 文字列 | purchased（購入済み）／ shipped（発送済み）／ delivered（到着済み） |
| purchased_at / shipped_at / delivered_at | 日時 | 各ボタンを押した日時 |

### fit_reports（フィット報告）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| order_id | 整数 FK → orders **UNIQUE** | 1回の購入につき1件 |
| length_fit | 文字列（20） | `too_small`（小さい）/ `slightly_small`（やや小さい）/ `just`（ちょうど）/ `slightly_large`（やや大きい）/ `too_large`（大きい）（05 の 1.6） |
| width_fit | 文字列 | 同上 |
| foot_length_at_report | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | **報告した時点の足長を写しておく**（後で足の情報を変更しても、報告時の値が残る） |
| foot_width_at_report | 文字列 | 報告時の足幅を写しておく（`normal` ／ `wide`） |
| created_at | 日時 | |

### price_evaluations（ビュー：価格の評価）
新しくテーブルを作るのではなく、既存のテーブルから計算する**ビュー**にする。

- **作るのは後**: 予測価格（A-33）ができて、価格の評価を集計するときに back 共通が作る。back 2.3 などの API からは使わない（評価・発表用のため）

| 列 | 元のデータ | 説明 |
|---|---|---|
| listing_id | listings.id | |
| model_id | listings.model_id | モデル別に集計できる |
| predicted_price | listings.predicted_price | 予測価格 |
| listed_price | listings.price | 出品価格 |
| sold_price | orders.price | 売れた価格 |
| listing_days | orders.purchased_at − listings.created_at | 出品期間（売れるまでの日数） |
| price_error | sold_price − predicted_price | 予測と実際の差 |

テーブルではなくビューにする理由:
- 予測価格・売れた価格・出品期間は、どれも**すでに listings と orders にある**
- 別のテーブルに写すと、同じ情報が2か所に入り、片方だけ更新されてずれる危険がある（正規化の考え方）
- ビューなら、元のデータが変われば自動で最新の値になる

### model_clusters（好みのグループ。教師なし学習の結果）
2026-12-11 に追加。中身は機械学習（教師なし）のチャットが MerRec の閲覧記録で作り、back 共通が手順ファイルで入れる。

| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | グループの番号（例: 1〜8） |
| name | 文字列（50） | 画面に出す名前（例:「Samba・Gazelle 系」） |

### model_cluster_weights（グループごとの、モデルの重み）
| 列 | 型 | 説明 |
|---|---|---|
| cluster_id | 整数 FK → model_clusters | 2つの列の組み合わせで主キー |
| model_id | 整数 FK → shoe_models | |
| weight | 小数（例: DECIMAL(6,4)） | そのグループの人がそのモデルをどれだけよく見るか（大きいほどよく見る）。計算の仕方は 07 |

- 会員のグループの決め方: 普段の靴（reference_shoes）の model_id について、weight がいちばん大きい cluster_id。model_id が NULL・どのグループにも重みがないときは「グループなし」（おすすめを出さない）
- 会員のグループは保存せず、A-61 を呼ぶたびに計算する（普段の靴を変えたらすぐ変わるように）
- 集めるデータ（CSV、`migrations/data/`）: `clusters.csv`（`cluster_id, name`）、`cluster_weights.csv`（`cluster_id, brand, model_code, weight`。brand・model_code で shoe_models を探す）

### 初期データ（固定のマスタ）
テーブルを作る手順ファイル（Alembic）の中で一緒に入れる。手元と本番で同じ値になる。

| テーブル | 入れる値 |
|---|---|
| purposes | 1 ビンディング（自転車）、2 登山、3 ゴルフ、4 ウインタースポーツ、5 マリン、6 キャンプ、7 街歩き（7 は 2026-12-09 に追加。手順ファイルを1つ足して入れる） |
| condition_ranks | A〜D（sort_order 1〜4）。description は OPEN-02 が決まるまで仮に「未決」。決まったら手順ファイルを1つ足して書き換える |

- 本番の Cloud SQL に残っている練習用の `chats` テーブルは、最初の手順ファイルで消す
- brands・shoe_models・model_purposes・size_charts: 登山は Caravan・mont-bell・Salomon、**街歩きは adidas・NIKE・asics・New Balance**（モデルとサイズ表。普段の靴の一覧にも同じものを使う）を入れる。中身（モデルの一覧とサイズ表）を集めてから、手順ファイルで入れる
- 出品の初期データは OPEN-D8 が決まってから別に考える

### 集めるデータの形（08 の 4-0a）
モデルとサイズ表は、次の2つの CSV で集める（Keigo が Gemini に集めさせる）。

- 文字コードは UTF-8、区切りはカンマ、1行目は列名
- 置き場所: `hackathon-backend/migrations/data/`（back 共通が、ここを読んで初期データの手順ファイルを作る）
- **`source_url` は必ず入れる**。Gemini の値を公式ページと見比べて確かめるため

**models.csv（→ brands・shoe_models・model_purposes）**

- 2026-12-11: 列 `retail_price_jpy`（日本の定価、円・税込み。任意）を足す。街歩きの 36 モデルは Keigo が集める
| 列 | 必須 | 例 | 説明 |
|---|---|---|---|
| brand | 必須 | Caravan | Caravan / mont-bell / Salomon / adidas / NIKE / asics / New Balance のどれか（書き方をそろえる） |
| model_name | 必須 | 登山靴モデルA | |
| model_code | 必須 | ABC-123 | 型番。同じブランドの中で重ならない |
| purposes | 必須 | 登山;キャンプ | purposes の name と同じ書き方。複数は `;` で区切る |
| is_wide | 必須 | false | `true` / `false` |
| image_url | 任意 | https://… | メーカーの公式画像。最初の1周は空欄でよい |
| source_url | 必須 | https://… | 情報を取ったページ |

**size_charts.csv（→ size_charts）**
| 列 | 必須 | 例 | 説明 |
|---|---|---|---|
| brand | 必須 | Salomon | models.csv と同じ書き方 |
| model_code | 任意 | （空欄） | 空欄ならブランド共通の表。値があればそのモデル独自の表 |
| size_label | 必須 | 26.5 | **cm の数字で、小数第1位まで**（例: `26.0`。`cm` は付けない）。Salomon も EU ではなく cm |
| size_cm | 必須 | 26.5 | サイズ表に書かれている cm の数字そのまま（Salomon は「注文サイズ」） |
| foot_length | 任意 | 26.0 | サイズ表に足長（例: Salomon の「足長実寸」）が書かれているときだけ。空欄なら size_cm を足長とみなす |
| source_url | 必須 | https://… | |

- **foot_length_min・max は CSV に書かず、back 共通が手順ファイルの中で計算する**（下の決まり）
  - 各行の足長 = `foot_length`（空欄なら `size_cm`。日本の靴の cm は足長を表す決まりのため）
  - foot_length_min = その行の足長
  - foot_length_max = 同じ表（同じ brand・model_code）で1つ上のサイズの足長 − 0.1。いちばん大きいサイズは 足長 + 0.4
  - 例: Salomon 26.5（足長 26.0）→ 26.0〜26.4 ／ mont-bell 29.0（次は 30.0）→ 29.0〜29.9
- Caravan・mont-bell は1つの商品のページから取った表だが、**ブランド共通の表（model_code は空欄）として使う**（最初の1周）
- ~~adidas・NIKE は普段の靴なので、models.csv には入れず、size_charts.csv（ブランド共通）だけでよい~~ → 2026-12-09 に変更: 街歩きの靴として **adidas・NIKE・asics・New Balance のモデルも models.csv に入れる**（用途は `街歩き`）。サイズ表はブランド共通の表を基本にし、モデルでサイズ感が違うと公式に書かれているものだけモデル独自の表を足す
- 街歩きの分は、登山の分と別のファイル（`models_town.csv`・`size_charts_town.csv`）で集め、back 共通が手順ファイルを足して入れる。adidas・NIKE のブランド共通の表がすでに入っているときは、新しいほうで置き換える

## 4. 設計のポイント

1. **二重購入の防止**: `orders.listing_id` を UNIQUE にし、購入の処理は「listings の status を on_sale → sold に変える」と「orders に1行入れる」を**1つのトランザクション**で行う。2人が同時に押しても、片方だけが成功する
2. **フィット報告は将来の学習データ**: 「足の寸法 × モデル × サイズ × 合ったか」が1行で分かるように、報告時の足の寸法を写しておく。これが、どこにも公開されていない自前のデータになる
3. **「その他」の出品**: model_id を NULL にし、ブランド名・モデル名を文字で持つ。mm 換算や「サイズに合う」の判定は、model_id があるときだけ行う
4. **価格の評価はビューで**: 予測価格の精度（予測と実際の差）や、売れるまでの日数を、データを重複させずに集計できる。発表で「予測はどれくらい当たったか」を示すのに使う

## 5. 未決事項

| # | 内容 | 質問 |
|---|---|---|
| OPEN-D8 | 初期データ | MerRec などのデータから出品の初期データを入れる。**後回し** |

## 6. 決定ログ

| 日付 | 決定事項 | 理由 |
|---|---|---|
| 2026-11-29 | 画像は DB に入れず、URL だけを持つ | DB を軽く保ち、画像の配信は保存サービスに任せるため |
| 2026-11-29 | 購入は orders.listing_id の UNIQUE とトランザクションで二重購入を防ぐ | 同時に購入ボタンが押されても、1人だけが買えるようにするため |
| 2026-11-29 | フィット報告に、報告時の足の寸法を写して保存する | 将来の学習データとして、報告時点の情報を正確に残すため |
| 2026-11-29 | DB は MySQL にする（OPEN-D1） | ユーザーの選択 |
| 2026-11-29 | 認証は Firebase Authentication を使う（OPEN-D2） | パスワードの安全な管理を任せられ、開発が楽になるため |
| 2026-11-29 | 用途はモデルに持たせる（OPEN-D3） | 用途はモデルの性質であり、出品ごとに入力させる必要がないため |
| 2026-11-29 | サイズ表はブランド共通とモデル独自の両方を持つ（OPEN-D4） | 同じブランドでもモデルによってサイズ感が違う場合に対応するため |
| 2026-11-29 | 予測価格を保存し、予測価格・売れた価格・出品期間をまとめて見られるようにする（OPEN-D5）。**テーブルではなくビューにする** | 予測の精度を評価して発表に使うため。データの重複を避けるためビューにする |
| 2026-11-29 | 普段の靴は adidas などの大手ブランドだけに対応する（OPEN-D6） | 20日間で用意できるサイズ表の数に限りがあるため |
| 2026-11-29 | shoe_models.is_wide はひとまず残す | model_code からワイドかどうかを判断するにはブランドごとの型番ルールが必要で、判定のたびに文字列を読み解くと間違いが起きやすいため。型番のルールが共通だと分かれば削除を再検討する |
| 2026-12-02 | purposes は6つの用途、condition_ranks は A〜D にする | 02 の変更に合わせるため |
| 2026-12-02 | 商品データ（ブランド・モデル・サイズ表）は登山の分から入れる | 最初の1周を登山だけで作るため |
| 2026-12-02 | 例の靴を仮の名前（ブランドA・登山靴モデルA）にする | 登山のブランドが未決のため（OPEN-D11） |
| 2026-12-05 | 表記サイズはタグのとおりの size_label と、cm に直した size_cm の両方を持つ（OPEN-D7）。足長などの寸法は cm の小数で持つ | タグのとおりの値を残して選び間違いを確かめられるようにしつつ、表示と判定は cm でそろえるため。Keigo の決定 |
| 2026-12-05 | size_cm の値の決め方を OPEN-D12 として残す | サイズ表は範囲なので、1つの値に決める決まりが別に必要なため |
| 2026-12-06 | purposes と condition_ranks の初期データを、テーブルを作る手順ファイルで入れる。purposes の id は 1〜6 に固定 | 手元と本番で同じ値にし、05 の例（`purpose_id: 2` = 登山）と合わせるため（back 共通の提案） |
| 2026-12-06 | 練習用の `chats` テーブルを、最初の手順ファイルで消す | Keigo の決定。使っておらず、今後も使わないため |
| 2026-12-07 | 登山で最初に対応するブランドは Caravan・mont-bell・Salomon（OPEN-D11）。普段の靴は adidas・NIKE（OPEN-D6） | Keigo の決定 |
| 2026-12-07 | size_cm はメーカーのサイズ表に書かれている cm の数字をそのまま使う。size_charts に size_cm の列を足す（OPEN-D12） | Keigo の決定 |
| 2026-12-07 | 1つのモデルに複数の用途を持たせる。shoe_models の purpose_id をやめ、model_purposes で結ぶ（OPEN-D10）。「その他」は出品時に用途を1つ選ぶ（OPEN-D9） | Keigo の決定 |
| 2026-12-07 | foot_width は `normal`／`wide`（03 の OPEN-S5）。普段の靴は1人1足。listings に purchase_year を足した。写真は size_tag 1枚＋normal 3〜9枚。sold の出品は編集・削除できない | Keigo の決定（02 の OPEN-03・04・07） |
| 2026-12-07 | モデルとサイズ表を集める形（models.csv・size_charts.csv）と置き場所を決めた | Gemini の結果を、そのまま初期データの手順ファイルにできるようにするため |
| 2026-12-07 | users の列の長さを書いた（firebase_uid 128・email 255・nickname 50） | back 共通が users を作ったときの値に合わせるため（2-3） |
| 2026-12-08 | size_charts.csv: size_label は全ブランド cm の数字にする。足長は foot_length の1列にし、min・max は back 共通が計算する（次のサイズの足長 − 0.1）。Caravan・mont-bell の表はブランド共通として使う | Keigo の決定。メーカーによって足長の範囲がない・1つの値しかないため、3社を同じ計算でそろえる |
| 2026-12-08 | shoe_models.image_url を NULL 可にした（models.csv でも任意） | Keigo の決定。Gemini で画像の URL が集まらなかったため、最初の1周は画像なしで進め、発表前に集め直す |
| 2026-12-08 | listings.size_label の例を cm（26.5）に直した | size_label を全ブランド cm にしたため |
| 2026-12-08 | listings の列の長さを書いた（other_brand_name 100・other_model_name 200・description は Text）。price_evaluations のビューは、価格の評価を集計するときに back 共通が作る | back 共通が 4-0b で作った長さに合わせるため。ビューは API から使わず、今は元になるデータもないため |
| 2026-12-09 | fit_reports の length_fit・width_fit の値を5段階に決めた | Keigo の決定（02 の OPEN-09） |
| 2026-12-09 | purposes に 7 街歩きを足す。brands に asics・New Balance を足す。reference_shoes に model_id（NULL 可）を足す。街歩きのモデルとサイズ表を集める（models_town.csv・size_charts_town.csv） | MVP の中心を街歩きにするため、普段の靴にモデルを入れるため（Keigo の決定） |
| 2026-12-11 | shoe_models に retail_price_jpy（日本の定価）・is_verified（未確認の印）を足し、model_code を NULL 可にした。listings に item_name・color を足した。model_clusters・model_cluster_weights を足した | Keigo の決定（02 の ML-01・ML-02・F-21） |
| 2026-12-12 | shoe_models.image_url に、街歩きの 36 モデルの画像の URL（バケットの `models/<ブランド>_<型番>.jpg`）を入れることにした | Keigo が画像を集めるため。一覧・モデル詳細の仮の画像を本物にする |

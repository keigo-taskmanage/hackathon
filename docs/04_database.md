# 04. データ設計

> ステータス: ドラフト（v0.2）
> 最終更新: 2026-12-06 21:47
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
| マスタ | shoe_models | 靴のモデル（商品マスタ）。用途を持つ | — | S-03, S-12 |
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
    purposes ||--o{ shoe_models : "分類する"
    condition_ranks ||--o{ listings : "評価する"

    listings ||--|{ listing_images : "1枚以上"
    listings ||--o| orders : "売れたら1件"
    orders ||--o| fit_reports : "到着後に1件"
```

## 3. テーブルの詳細

### users（会員）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| firebase_uid | 文字列 UNIQUE | Firebase Authentication の会員 ID。ログイン中の人がどの会員かを、これで特定する |
| email | 文字列 | Firebase 側にもあるが、表示用に写しを持つ |
| nickname | 文字列 | |
| created_at | 日時 | |

### foot_profiles（足の情報）
| 列 | 型 | 説明 |
|---|---|---|
| user_id | 整数 PK・FK → users | 1人1件 |
| foot_length | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | 足長 |
| foot_width | 未決 | 入力形式が未決（03 の OPEN-S5） |
| updated_at | 日時 | |

### reference_shoes（普段履いている靴）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| user_id | 整数 FK → users | 1対多にしておけば、1足でも複数でも対応できる（件数は 02 の OPEN-03） |
| brand_id | 整数 FK → brands | adidas などの大手ブランドだけに対応する（OPEN-D6） |
| size_label | 文字列 | 表記サイズ（タグのとおり） |
| size_cm | 小数（cm、小数第1位まで。例: DECIMAL(4,1)）・NULL 可 | size_label を cm に直した値。値の決め方は OPEN-D12。サイズ表にないときは NULL |

### brands（ブランド）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| name | 文字列 UNIQUE | 例: ブランドA, adidas |

### shoe_models（靴のモデル）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| brand_id | 整数 FK → brands | |
| purpose_id | 整数 FK → purposes | **用途はモデルに持たせる** |
| name | 文字列 | 例: 登山靴モデルA |
| model_code | 文字列 | 型番（例: ABC-123）。タグの読み取り（F-20）の照合に使う |
| is_wide | 真偽 | ワイド版かどうか |
| image_url | 文字列 | メーカーの公式画像 |

### size_charts（サイズ表 ＝ ブランド別・モデル別の補正表）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| brand_id | 整数 FK → brands | |
| model_id | 整数 FK → shoe_models・NULL 可 | NULL ならブランド共通の表。値があればそのモデル独自の表 |
| size_label | 文字列 | 表記サイズ（タグのとおり） |
| foot_length_min | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | 例: 26.5 |
| foot_length_max | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | 例: 26.8 |

- 「サイズに合う」の判定（F-06）は、**モデル独自の表があればそれを使い、なければブランド共通の表を使う**
- 普段の靴（adidas など）の表もここに入れる

### purposes（用途）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | **1〜6 に固定**（下の初期データの順） |
| name | 文字列 | ビンディング（自転車）／登山／ゴルフ／ウインタースポーツ／マリン／キャンプ。2階層目は未決（02 の OPEN-11） |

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
| other_brand_name | 文字列・NULL 可 | 「その他」のときだけ入れる |
| other_model_name | 文字列・NULL 可 | 「その他」のときだけ入れる |
| other_purpose_id | 整数 FK → purposes・NULL 可 | 「その他」のときだけ入れる（OPEN-D9） |
| size_label | 文字列 | 表記サイズ。**タグのとおり**に保存する（例: "42.5"） |
| size_cm | 小数（cm、小数第1位まで。例: DECIMAL(4,1)）・NULL 可 | 出品時にサイズ表から計算して入れる。「その他」の出品は NULL。値の決め方は OPEN-D12 |
| condition_rank | 文字列 FK → condition_ranks | |
| price | 整数 | 出品価格（円）。編集で変わる |
| predicted_price | 整数・NULL 可 | 出品時に表示した予測価格 |
| description | 文字列・NULL 可 | 任意 |
| status | 文字列 | on_sale（出品中）／ sold（売れた）／ deleted（削除） |
| created_at / updated_at | 日時 | created_at が出品を始めた日時 |

### listing_images（出品の写真）
| 列 | 型 | 説明 |
|---|---|---|
| id | 整数 PK | |
| listing_id | 整数 FK → listings | |
| url | 文字列 | Cloud Storage などの URL |
| kind | 文字列 | normal（通常）／ size_tag（サイズタグ） |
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
| length_fit | 文字列 | 選択肢は未決（02 の OPEN-09） |
| width_fit | 文字列 | 同上 |
| foot_length_at_report | 小数（cm、小数第1位まで。例: DECIMAL(4,1)） | **報告した時点の足長を写しておく**（後で足の情報を変更しても、報告時の値が残る） |
| foot_width_at_report | 未決 | 同上 |
| created_at | 日時 | |

### price_evaluations（ビュー：価格の評価）
新しくテーブルを作るのではなく、既存のテーブルから計算する**ビュー**にする。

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

### 初期データ（固定のマスタ）
テーブルを作る手順ファイル（Alembic）の中で一緒に入れる。手元と本番で同じ値になる。

| テーブル | 入れる値 |
|---|---|
| purposes | 1 ビンディング（自転車）、2 登山、3 ゴルフ、4 ウインタースポーツ、5 マリン、6 キャンプ |
| condition_ranks | A〜D（sort_order 1〜4）。description は OPEN-02 が決まるまで仮に「未決」。決まったら手順ファイルを1つ足して書き換える |

- 本番の Cloud SQL に残っている練習用の `chats` テーブルは、最初の手順ファイルで消す
- brands・shoe_models・size_charts は OPEN-D11（登山のブランド）、出品の初期データは OPEN-D8 が決まってから別に考える

## 4. 設計のポイント

1. **二重購入の防止**: `orders.listing_id` を UNIQUE にし、購入の処理は「listings の status を on_sale → sold に変える」と「orders に1行入れる」を**1つのトランザクション**で行う。2人が同時に押しても、片方だけが成功する
2. **フィット報告は将来の学習データ**: 「足の寸法 × モデル × サイズ × 合ったか」が1行で分かるように、報告時の足の寸法を写しておく。これが、どこにも公開されていない自前のデータになる
3. **「その他」の出品**: model_id を NULL にし、ブランド名・モデル名を文字で持つ。mm 換算や「サイズに合う」の判定は、model_id があるときだけ行う
4. **価格の評価はビューで**: 予測価格の精度（予測と実際の差）や、売れるまでの日数を、データを重複させずに集計できる。発表で「予測はどれくらい当たったか」を示すのに使う

## 5. 未決事項

| # | 内容 | 質問 |
|---|---|---|
| OPEN-D6 | 普段の靴として対応するブランド | adidas のほかに、どのブランドに対応しますか？（例: NIKE, New Balance, ASICS） |
| OPEN-D11 | 登山で最初に対応する靴のブランド | 登山の1周のために、どのブランドのモデルとサイズ表を用意しますか？（2〜3ブランドを提案） |
| OPEN-D12 | size_cm の値の決め方 | サイズ表は足長の範囲（例: 42.5 = 26.5〜26.8cm）なので、size_cm に1つの値を入れるには決まりが要ります。提案: メーカーのサイズ表に書かれている cm の値をそのまま使う（size_charts に size_cm の列を足す）。書かれていない場合は範囲の下限を使う。どうしますか？ |
| OPEN-D8 | 初期データ | MerRec などのデータから出品の初期データを入れる。**後回し** |
| OPEN-D9 | 「その他」の出品の用途 | 用途をモデルに持たせたため、モデルのない「その他」の出品には用途がありません。「その他」のときだけ、出品時に用途を選んでもらう形でよいですか？ |
| OPEN-D10 | 1つのモデルに複数の用途 | 例えば「登山にもキャンプにも使える」モデルのように、1つのモデルに用途が複数あることはありますか？（ある場合は、モデルと用途を結ぶテーブルが別に必要） |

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

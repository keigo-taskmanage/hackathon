# 06. システム構成

> ステータス: ドラフト（v0.2）
> 最終更新: 2026-12-12 01:33
> 関連: [04_database.md](04_database.md), [05_api.md](05_api.md)

## 0. 決まっていること（課題の指定）

| 役割 | 使うもの |
|---|---|
| フロントエンド | React → **Vercel** にデプロイ |
| バックエンド | Python → **Cloud Run** にデプロイ |
| DB | **Cloud SQL**（MySQL） |
| 認証 | Firebase Authentication |
| AI API | **OpenAI API**（2026-12-11 に Gemini から変更。Keigo の決定。課題の指定は Gemini なので注意） |

## 1. 全体の構成

```mermaid
flowchart LR
    U[利用者のブラウザ]

    subgraph Vercel
        FE[React]
    end

    subgraph Google Cloud
        BE[Cloud Run<br/>Python API<br/>＋学習済みモデル]
        DB[(Cloud SQL<br/>MySQL)]
        GCS[Cloud Storage<br/>画像]
        SM[Secret Manager<br/>パスワード・APIキー]
    end

    FA[Firebase<br/>Authentication]
    GM[OpenAI API]

    U --> FE
    FE -->|ログイン| FA
    FE -->|API 呼び出し<br/>＋IDトークン| BE
    BE -->|トークンの確認| FA
    BE --> DB
    BE --> GCS
    BE --> GM
    BE -.起動時に読む.-> SM
    U -.画像を表示.-> GCS
```

### 各部品の役割
| 部品 | 役割 |
|---|---|
| React（Vercel） | 画面を表示する。データは全部 API から取ってくる |
| Firebase Authentication | 会員登録・ログイン。ID トークン（通行証）を発行する |
| Cloud Run（Python API） | 05 の API を提供する。学習済みの価格予測モデルもここで動かす |
| Cloud SQL（MySQL） | 04 のテーブルを保存する |
| Cloud Storage | 出品の写真・サイズタグの写真を保存する |
| Secret Manager | DB のパスワードや Gemini の API キーなど、秘密の情報を保管する |
| OpenAI API | サイズタグの読み取り（F-20、A-32）。2026-12-11 から Must |

## 2. 機械学習の置き場所

**学習（重い処理）と推論（予測を返す処理）を分ける。**

```
【学習】Google Colab で行う（アプリとは別）
  MerRec などのデータ → 前処理 → 学習 → モデルのファイルを保存
                                            │
                                            ▼ ファイルを API に同梱する
【推論】Cloud Run の API の中で行う
  出品画面 → A-33 予測価格 → モデルのファイルを読み込んで予測 → 価格を返す
```

- 理由: 学習は時間とメモリを大量に使うため、Cloud Run の中では行わない。API は「保存されたモデルを読み込んで答えるだけ」にすると、速く安定する
- 教師なし学習の結果（例: クラスタの番号）は、事前に計算して DB に入れておく形を想定（テーマが決まってから 07 で決める）

## 3. リポジトリの構成

1つのリポジトリにまとめる。

```
hackathon/
├── docs/              設計書（このファイルなど）
├── hackathon-frontend/ React（既存のフォルダ名のまま）
├── hackathon-backend/  Python API
│   ├── api/
│   │   ├── main.py        アプリの入口
│   │   ├── database.py    DB への接続
│   │   ├── models.py      DB のテーブルの定義（機械学習のモデルではない）
│   │   ├── schemas.py     リクエスト・レスポンスの形
│   │   ├── routers/       API の窓口（05 の URL ごと）
│   │   ├── services/      処理の中身（購入の手順など）※これから作る
│   │   ├── repositories/  DB の読み書き ※これから作る
│   │   └── ml/            学習済みモデルの読み込みと予測 ※これから作る
│   ├── models/        学習済みモデルのファイル ※これから作る
│   ├── tests/         ※これから作る
│   ├── requirements.txt
│   └── Dockerfile     Cloud Run 用
└── ml/                学習用のコード・ノートブック（データ本体は入れない）
```

### バックエンドを3層に分ける理由
| 層 | 役割 | 例（購入） |
|---|---|---|
| routers | リクエストを受け取り、レスポンスを返すだけ | `POST /listings/{id}/purchase` を受け付ける |
| services | アプリのルール・手順 | 「自分の出品は買えない」「売り切れなら 409」 |
| repositories | DB とのやりとり | listings を更新し、orders に1行入れる |

こう分けると、「API の形」「ルール」「DB」を別々に直せる。テストも書きやすくなる。

## 4. 開発環境と本番環境

| | 開発（手元の PC） | 本番 |
|---|---|---|
| React | `npm start`（localhost:3000） | Vercel |
| API | `uvicorn --env-file .env` で起動（localhost:8000）。Python 3.13 | Cloud Run |
| DB | Docker で立ち上げた MySQL 8.0（`hackathon-backend/compose.yaml`） | Cloud SQL（MySQL 8.0.46） |
| 画像 | 本番と同じ Cloud Storage のバケット（手元からは `gcloud auth application-default login` でつなぐ） | Cloud Storage |
| 認証 | Firebase（同じプロジェクト） | Firebase |

### 環境ごとに変える設定（環境変数）
| 設定 | 例 | 秘密か |
|---|---|---|
| DB の接続先 | 本番: `MYSQL_SOCKET`（Cloud SQL のソケット）／手元: `MYSQL_HOST`・`MYSQL_PORT`（Docker の MySQL） | |
| DB のユーザー名・DB 名 | `MYSQL_USER`・`MYSQL_DATABASE` | |
| DB のパスワード | `MYSQL_PWD` | 秘密 |
| OpenAI の API キー | `OPENAI_API_KEY`（Cloud Run にすでにある）。手元は `.env` に入れる（git に入れない）。使うのは A-32・A-38 だけ | 秘密 |
| 画像を保存するバケット名 | `GCS_BUCKET_NAME`。バケットは Keigo が作る（us-central1、誰でも読める・書けるのは Cloud Run だけ）。中は `listings/`（出品の写真。A-31 が入れる）と `models/`（モデルの画像。Keigo が手で入れる。2026-12-12） | |
| 許可するフロントの URL（CORS） | localhost:3000 / Vercel の URL | |
| API の URL（React 側） | `REACT_APP_API_URL`。localhost:8000 / Cloud Run の URL | |
| Firebase の画面用の設定（React 側） | `REACT_APP_FIREBASE_API_KEY`・`REACT_APP_FIREBASE_AUTH_DOMAIN`・`REACT_APP_FIREBASE_PROJECT_ID`・`REACT_APP_FIREBASE_APP_ID`。手元は `.env.development.local`、本番は Vercel に設定する。値は Firebase の画面の `firebaseConfig` | 秘密ではない（ブラウザに配られる値） |

- **秘密の情報は Git に入れない**。開発では `.env` ファイル（`.gitignore` に入れる）、本番では Secret Manager を使う
- React 側の `REACT_APP_〇〇` は、ビルドしたときに画面の JS に埋め込まれる。**秘密の値を入れてはいけない**（Firebase の4つは公開してよい値）
- **CORS**: ブラウザは、別のドメインの API を勝手に呼べない仕組みになっている。API 側で「Vercel の URL からの呼び出しは許可する」と設定する必要がある

## 5. デプロイの流れ

| 対象 | 方法 |
|---|---|
| React | GitHub に push すると Vercel が自動でデプロイする |
| API | **`hackathon-backend` ブランチに push すると、Cloud Build が自動で Cloud Run にデプロイする**（main への push では更新されない。08 の P-7） |
| DB の変更 | **Alembic** を使う（下の「DB の変更の流れ」） |

### DB の変更の流れ（Alembic）
- `models.py` を変えたら、Alembic で変更の手順ファイル（`hackathon-backend/migrations/`）を作り、git に入れる
- **API の起動時に、自動で DB を最新にする**。手元も本番も同じ。新しい手順がなければ何もしない
- 本番は push → Cloud Run の新しい版の起動時に実行される。失敗したら新しい版は起動せず、古い版が動き続ける
- 起動が重なっても、MySQL のロックで1つずつ実行される（back 共通が確認）
- 起動時の `create_all` はやめる
- **注意**: 列やテーブルを消す手順は、push しただけで本番のデータが消える。そういう手順ファイルは、push の前に Keigo が中身を確かめる

**最初の作業**（完了）: 「Hello」を返すだけの API を Cloud Run にデプロイし、Vercel の React から呼べることを確認する。ここで CORS や接続の問題を早めに片付ける。

## 6. 未決事項

なし（2026-11-29 時点）

## 7. 決定ログ

| 日付 | 決定事項 | 理由 |
|---|---|---|
| 2026-11-29 | 学習は手元で行い、学習済みモデルのファイルを API に同梱して推論する | 学習は重く、Cloud Run の中で行うと遅く不安定になるため |
| 2026-11-29 | バックエンドを routers / services / repositories の3層に分ける | API の形・ルール・DB を別々に直せて、テストも書きやすいため |
| 2026-11-29 | 秘密の情報は Git に入れず、開発は .env、本番は Secret Manager で管理する | API キーやパスワードの漏えいを防ぐため |
| 2026-11-29 | 最初に「Hello」API のデプロイと疎通確認を行う | CORS や接続の問題を、機能を作る前に片付けるため |
| 2026-11-29 | バックエンドは FastAPI（OPEN-A1） | API の仕様書を自動で作れ、05 の設計をそのまま確かめられるため |
| 2026-11-29 | Gemini API は必須ではない。使う場合はサイズタグの読み取りに使う（OPEN-A2） | 課題で必須とされていないため。F-20 は Should のまま |
| 2026-11-29 | 画像はバックエンドが受け取り、Cloud Storage に保存する（OPEN-A3） | MVP として最も単純な形のため |
| 2026-11-29 | フロントのフォルダ名は hackathon-frontend/ のまま（OPEN-R1） | 既存のまま使うため |
| 2026-11-29 | 開発用の MySQL は Docker で立ち上げる（OPEN-R2） | 普段から Docker で作業しているため |
| 2026-11-29 | 学習は Google Colab で行う（OPEN-R3） | GPU やメモリを手元の PC に頼らずに使えるため |
| 2026-11-29 | Google Cloud と Firebase は同じプロジェクトにまとめる（OPEN-R4） | Cloud Run から Firebase のトークン確認を少ない設定で行えるため |
| 2026-12-02 | バックエンドのフォルダ構成を実物（`hackathon-backend/api/`）に合わせる | すでに動いている形を活かすため。まだないフォルダは「これから作る」と書いた |
| 2026-12-05 | DB の環境変数の名前を書いた。本番はソケット（`MYSQL_SOCKET`）、手元はホストとポートでつなぐ | 手元の Docker の MySQL と本番の Cloud SQL を、同じコードで切り替えるため（back 共通が実装） |
| 2026-12-06 | API のデプロイは `hackathon-backend` ブランチへの push で自動（手動の記述を直した） | 実際の仕組みに合わせるため（P-7、back 共通の報告） |
| 2026-12-06 | DB の変更は Alembic で行い、API の起動時に自動で最新にする。`create_all` はやめる | 手元と本番で同じ手順でテーブルを作れ、変更の記録が git に残るため（back 共通の提案） |
| 2026-12-07 | DB のバージョンを書いた。本番は MySQL 8.0.46、手元は 8.0 | 手元と本番が同じ 8.0 系であることを確かめたため（08 の P-11） |
| 2026-12-07 | Firebase の画面用の設定を、環境変数 `REACT_APP_FIREBASE_〇〇` の4つにした | front 共通の提案（2-4）。Vercel と手元で値を切り替えられるようにするため |
| 2026-12-08 | 画像のバケットは手元と本番で1つにし、名前は環境変数 `GCS_BUCKET_NAME` にした | 手元用のバケットや保存の仕組みを別に作らずに済むため。写真は画面にそのまま出すので、読むのは誰でもできるようにする |
| 2026-12-11 | AI API を Gemini から OpenAI に変えた。キーは `OPENAI_API_KEY` | Keigo の決定 |
| 2026-12-12 | バケットに `models/`（モデルの画像）を足した。OpenAI のキーは A-32・A-38（状態の判定）で使う | Keigo の決定（02 の F-17、04 の shoe_models.image_url） |

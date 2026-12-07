# 08. 進捗

> ステータス: 運用中
> 最終更新: 2026-12-06 22:42
> 関連: [05_api.md](05_api.md), [06_architecture.md](06_architecture.md)

## 0. 使い方
- **書くのは設計相談チャット**（`docs/` を書けるのがこのチャットだけのため）。作業が終わったら、Keigo が結果を設計相談チャットに伝える
- 「完了」は、**実際に動かして確かめたものだけ**に付ける
- 状態: 未着手 ／ 作業中 ／ 完了 ／ 止まっている ／ 未確認（できているか分からない）

## 1. 今の段階
**Phase 2 共通部分**（Phase 1 と 2.5 は 2026-12-05 に完了）。`errors.py` と `client.ts` は完了。`auth.py` と フロントの Firebase は Phase 4 の前に作る。今は Phase 3 の準備中

| Phase | 内容 | 状態 |
|---|---|---|
| 0 | 設計（01〜06） | ひと通り完了（未決事項は残っている） |
| 1 | 疎通確認 | **完了**（2026-12-05） |
| 2 | 共通部分（`errors.py` → `client.ts` → `auth.py`） | 作業中 |
| 2.5 | 手元の開発環境（Python・Docker の MySQL）と 1-3 | **完了**（2026-12-05）。PR #12 で main に入った |
| 3 | 最初の1本（A-13 用途の一覧を、DB から画面まで通す） | 準備中（2c章）。**終わったら `HelloCheck` を消す** |
| 4 | 登山の1周（登録 → 出品 → 検索 → 購入 → フィット報告） | 未着手 |
| 5 | 機械学習（07_ml.md の設計から） | 未着手 |

## 2. Phase 1 疎通確認の作業

| # | 作業 | 担当 | 状態 | メモ |
|---|---|---|---|---|
| 1-1 | `/hello` が DB や OpenAI の設定なしでも動くようにする | back 共通 | **不要になった** | Cloud Run では動いている。OpenAI は chats を外して不要に |
| 1-2 | CORS の設定を足す（localhost:3000 と `https://hackathon-tau-khaki.vercel.app`）。あわせて `/chats` を外す | back 共通 | **完了**（2026-12-04） | 6b31d7a。PR #11 で main に入った |
| 1-3 | 手元で API を起動し、`/hello` が返ることを確認 | back 共通 | **完了**（2026-12-05） | Python 3.13.15（pyenv）と Docker の MySQL 8.0 で起動した。使い方は `hackathon-backend/.env.example` と `compose.yaml` |
| 1-4 | Cloud Run にデプロイし、`/hello` を確認 | Keigo ＋ back 共通 | **完了**（2026-12-02） | 200 が返る。https://hackathon-213870581250.us-central1.run.app 。1-2 の後に再デプロイが必要（1-4b） |
| 1-4b | 1-2 の変更を Cloud Run に反映し、CORS の応答ヘッダーを確認 | Keigo ＋ back 共通 | **完了**（2026-12-04） | 許可した URL にはヘッダーが返り、許可していない URL には返らない。`/chats` は 404。back 共通と設計相談の両方で curl で確認 |
| 1-5 | 画面に `/hello` の結果を出す（API の URL は環境変数 `REACT_APP_API_URL`） | front 共通 | **完了**（2026-12-04） | `HelloCheck`。全ページのヘッダーの下に送り先と結果を出す。82cdbce（main に PR #9 で入った）。手元で表示を確認。API につながらないときの表示も予定どおり。確認用なので後で消す |
| 1-6 | 手元の React → Cloud Run の API で表示を確認 | front 共通 | **省略**（報告なし） | 本番（1-8）で同じ経路を確認できたため。手元の画面でつまずいたら行う |
| 1-7 | Vercel に `REACT_APP_API_URL` を設定してデプロイ | Keigo ＋ front 共通 | **完了**（2026-12-05） | 設定して Redeploy した。本番の JS に Cloud Run の URL が入っていることを、front 共通と設計相談の両方で確認 |
| 1-8 | **Vercel の画面に Cloud Run の返事が出ることを確認** | Keigo | **完了**（2026-12-05） | 本番の URL で「成功: Hello World! …」が出た。**確認は本番の URL を直接開いて行う**（Deployments の「Visit」はデプロイごとの URL なので CORS で失敗する。P-8） |

## 2b. Phase 2 共通部分の作業

| # | 作業 | 担当 | 状態 | メモ |
|---|---|---|---|---|
| 2-1 | `api/errors.py`: どのエラーも [05](05_api.md) 1.3 の形で返す | back 共通 | **完了**（2026-12-06） | PR #13 で main に入った（c92cda3）。本番の Cloud Run で、`GET /hello` 200、`POST /hello` 405 `METHOD_NOT_ALLOWED`、存在しない URL 404 `NOT_FOUND` を設計相談でも確認。500 のときも CORS のヘッダーが付くように、ミドルウェアで作ってある |
| 2-2 | `src/api/client.ts`: `apiFetch` と `ApiError`（05 の 1.8） | front 共通 | **完了**（2026-12-06） | PR #14 で main に入った（ba4db28、中身は 8224b45）。テスト11本が通る。本物の Cloud Run で、ない API が `ApiError(404, NOT_FOUND)` になった。ほかに決めたこと: JSON の文字列を送るときは `Content-Type` を自動で付ける（FormData のときは付けない）、204 は `undefined` を返す、`REACT_APP_API_URL` がないときは送らずに `NETWORK_ERROR` |
| 2-3 | `api/auth.py`: Firebase のトークンを確かめる（05 の 1.1, 1.8） | back 共通 | 未着手 | Phase 4 の会員登録の前までに作ればよい。Firebase Admin SDK と Cloud Run の権限の設定が要る |
| 2-4 | フロントに Firebase を入れ、`apiFetch` でトークンを付ける（`client.ts` の TODO） | front 共通 | 未着手 | 2-3 と同じ時期（Phase 4 の会員登録の前）。ログイン画面（S-08）は front S-07/08 の担当なので、front 共通はログインの土台（Firebase の初期化・ID トークンの取り出し）まで |

2-1 の確認の目安（手元の API で確かめる）:

| 試すこと | 期待する結果 |
|---|---|
| `AppError(409, "LISTING_SOLD_OUT", "…")` を投げる仮の確認用 API を呼ぶ | 409 と `{"error": {"code": "LISTING_SOLD_OUT", "message": "…"}}` |
| 型の違う値を送る（例: 数字の欄に文字） | **422 ではなく 400** と `VALIDATION_ERROR` |
| 存在しない URL を開く | 404 と `NOT_FOUND`（FastAPI の初期の `{"detail": …}` ではなく 1.3 の形） |
| 予期しないエラー（わざと例外を起こす） | 500 と `INTERNAL_ERROR`。エラーの詳しい中身は返さず、ログにだけ出す |
| `POST /hello`（メソッド違い） | 405 と `METHOD_NOT_ALLOWED`（05 の 1.7 に追加） |
| `/hello` | 今までどおり 200 |

- 確認用の API は、確かめ終わったら消す
- 1.7 にない場合が出たら、自分で code を決めずに設計相談チャットへ報告する（405 はこれで決めた）

## 2c. Phase 3 最初の1本の作業（A-13 用途の一覧）

| # | 作業 | 担当 | 状態 | メモ |
|---|---|---|---|---|
| 3-1 | Alembic を入れ、起動時に DB を最新にする。`create_all` をやめる | back 共通 | **完了**（2026-12-06） | f04f82f（`hackathon-backend` ブランチ、手元のコミットだけ）。06 の5章 |
| 3-2 | purposes・condition_ranks のテーブルと初期データの手順ファイル。`chats` テーブルを消す手順も入れる | back 共通 | **完了**（2026-12-06） | f04f82f。手順ファイルは `migrations/versions/20261206_2149_230940f231ca.py`。`chats` を消す手順は最後にあり、元に戻さない |
| 3-3 | `main.py` で `/api/v1` をまとめて付ける | back 共通 | **完了**（2026-12-06） | f04f82f。`V1_ROUTERS` の一覧に router を足す形 |
| 3-4 | A-13 `GET /api/v1/purposes`（`get_purposes`）。あわせて A-14 `GET /api/v1/condition-ranks` | back 2.2 マスタ | **完了**（2026-12-06） | routers → services → repositories の3層。A-11・A-12 は brands・shoe_models のテーブルができてから（OPEN-D11）。A-12 のないブランドは 404（05 に追加） |
| 3-5 | 本番に push し、`/api/v1/purposes` が6つ返ることを確認 | Keigo ＋ back | **完了**（2026-12-06） | 11a2ebd を `hackathon-backend` に push。本番で `/api/v1/purposes`（6つ）、`/api/v1/condition-ranks`（A〜D）、`/hello` が 200。手順ファイル2つ（230940f231ca・8a59e463c762）が本番で実行され、`chats` テーブルは消えた（P-12）。**main への PR はまだ** |
| 3-6 | ホームに用途の一覧を表示する（`getPurposes`） | front S-01 ホーム | 未着手（**次の作業**） | 2-2 `client.ts` を使う。本番の API はもう返る |
| 3-7 | `HelloCheck` を消す | front 共通 | 未着手 | 3-6 が本番で動いたら |

## 3. 見つかった問題

| # | 内容 | 対応案 | 状態 |
|---|---|---|---|
| P-1 | `database.py` が `MYSQL_SOCKET` を必須にしていて、手元の Docker の MySQL につなげなかった | `MYSQL_SOCKET` があればソケット、なければ `MYSQL_HOST`・`MYSQL_PORT` でつなぐ形にした（5fb1558） | **解決** |
| P-2 | `chats.py` は読み込み時に `OpenAI()` を作るため、`OPENAI_API_KEY` がないと API 全体が起動しなかった | chats を外した（6b31d7a） | **解決** |
| P-3 | CORS の設定がなかった | `CORSMiddleware` を足した（1-2, 1-4b） | **解決** |
| P-4 | `/hello` の URL に `/api/v1` が付いていない（05 の決まりは付ける） | 疎通確認は `/hello` のまま。本番の API（Phase 3 から）で付ける | 対応不要（案） |
| P-5 | `docs/` と、フロントの `pages/`・`components/` などが git に入っていなかった | b59d797 でコミットし、main に入った | **解決** |
| P-6 | `POST /chats` が認証なしで公開されていた | chats を外し、Cloud Run で 404 を確認した（1-4b）。**OpenAI の使用量の確認は Keigo が行う**。DB の `chats` テーブルには、これまでの質問と回答が残っている（外からは読めない） | **解決**（使用量の確認待ち） |
| P-7 | 自動デプロイ（Cloud Build のトリガー）の対象は `^hackathon-backend$` ブランチだけ（2026-12-03 に Keigo が画面で確認） | **このままにする**。バックエンドの更新は「main を pull → 取り込む → 直す → `hackathon-backend` に push → 動作確認 → main に PR」の順で行う | **解決**（決定済み） |
| P-8 | Vercel の Preview や、デプロイごとの URL からは、CORS で止められて API を呼べない。Deployments の画面の「Visit」もこの URL を開く | 確認は本番の URL（https://hackathon-tau-khaki.vercel.app）を直接開いて行う。Preview から呼ぶ必要が出たら、そのとき許可の仕方を考える | 対応不要（決定） |
| P-9 | `chats.py`・`Chat` の定義・`openai` が残っていた | 消した（5fb1558）。DB の `chats` テーブルは本番の Cloud SQL に残っている（使っていない） | **解決** |
| P-10 | Phase 2.5 の変更が未コミットだった | バックの変更（5fb1558）と docs の変更（a2ee521）を別のコミットにし、PR #12 で main に入った。その後も Cloud Run の `/hello` が 200 を返すことを設計相談で確認 | **解決** |
| P-11 | 手元の MySQL は仮に 8.0。Cloud SQL のバージョンと違うと、手元では動くのに本番で動かないことがある | Keigo が Cloud SQL のバージョンを確認し、`compose.yaml` を合わせる | 要確認（Keigo） |
| P-12 | 本番の Cloud SQL に、使っていない `chats` テーブルが残っていた | 最初の手順ファイル（230940f231ca）で消した（3-5） | **解決** |

## 4. 進捗の記録

| 日付 | できたこと |
|---|---|
| 2026-11-29 | 設計 01〜06 のドラフトができた |
| 2026-12-02 | 対象を6つに広げ、最初の1周を登山に決めた。MerRec の結果を 00 に記録した |
| 2026-12-02 | フロントとバックのやり取りの形を 05 で確定した |
| 2026-12-02 | Phase 1 を始めた。コードを読み、P-1〜P-5 を見つけた（まだ動かしてはいない） |
| 2026-12-02 | Cloud Run の `/hello` が 200 を返すことを確認（1-4 完了）。Vercel も公開済み |
| 2026-12-03 | 設計相談チャットからも確認: `/hello` は 200、CORS のヘッダーなし、Vercel は 200。P-6 と P-7 を追加 |
| 2026-12-04 | front 共通: `HelloCheck` を作り、手元で表示を確認した（1-5 完了）。P-5 解決、P-7 は決定済み |
| 2026-12-04 | back 共通: CORS を足し `/chats` を外して Cloud Run に反映した（1-2, 1-4b 完了）。P-2・P-3・P-6 解決 |
| 2026-12-05 | **Phase 1 完了**。本番の Vercel の画面に Cloud Run の返事が出た（1-7, 1-8）。CORS の変更は PR #11 で main に入った |
| 2026-12-05 | OPEN-D7 を決めた（size_label と size_cm の両方を持つ）。04・05 に反映 |
| 2026-12-05 | back 共通: 手元で API と Docker の MySQL が動いた（Phase 2.5・1-3 完了）。P-1・P-9 解決。変更は未コミット（P-10） |
| 2026-12-06 | Phase 2.5 の変更が PR #12 で main に入った（P-10 解決）。Cloud Run の `/hello` は 200 のまま |
| 2026-12-06 | Phase 2 を始めた。`errors.py` から作る |
| 2026-12-06 | back 共通の提案で、05 の 1.7 に 405 `METHOD_NOT_ALLOWED` を足した。`VALIDATION_ERROR` の message に項目名を入れることも 05 に書いた |
| 2026-12-06 | front 共通の提案で、05 の 1.8 にフロントだけで使う code（`NETWORK_ERROR`・`UNKNOWN_ERROR`）と `/api/v1` の付け方を書いた |
| 2026-12-06 | back 共通: `errors.py` ができた（2-1 完了、PR #13・c92cda3）。本番でも 1.3 の形で返ることを確認 |
| 2026-12-06 | back 共通が Phase 3 の準備（Alembic・初期データ）を手元で確認した。06・04・05 に反映 |
| 2026-12-06 | front 共通: `client.ts` ができた（2-2 完了、PR #14）。本番の Cloud Run で 404 が `ApiError` になることを確認 |
| 2026-12-06 | Phase 3: back 共通の 3-1〜3-3 と back 2.2 の 3-4（A-13・A-14）が手元で完了。まだ push していない |
| 2026-12-06 | 3-5 完了: 本番で A-13・A-14 が動いた。Alembic の手順ファイル2つが本番で実行され、`brands`・`shoe_models` のテーブル（中身は空）もできた。push は、GitHub 側の PR #15 を `git pull --no-rebase` で取り込んでから通った |

## 5. 決定ログ

| 日付 | 決定事項 | 理由 |
|---|---|---|
| 2026-12-02 | 進捗をこのファイルに記録する。07 は機械学習の設計に空けておく | 進み具合と問題を1か所で見られるようにするため |
| 2026-12-03 | 疎通確認のために DB の処理を外す案はやめる | Cloud Run では DB の設定が入っていて動いているため |
| 2026-12-03 | Cloud Build のトリガーの対象は `hackathon-backend` ブランチのままにする（P-7） | Keigo の決定 |
| 2026-12-04 | 疎通確認は Vercel の本番の URL で行い、CORS で Preview の URL は許可しない（P-8） | 許可する URL を最小にするため。Preview は今は使わない |
| 2026-12-04 | 1-6 は手元の React から Cloud Run の API を呼んで確認する。手元の API（1-3）は Phase 3 の前に回す | 手元に Python と DB の環境がなく、疎通確認に必須ではないため |
| 2026-12-05 | `HelloCheck` は Phase 3 が終わったら消す | 確認用の仮の表示のため。A-13 の表示ができれば疎通の確認は要らなくなる |
| 2026-12-06 | Phase 2 は `errors.py` → `client.ts` → `auth.py` の順にする。`auth.py` は Phase 4 の前まででよい | `errors.py` は設定なしで作れて、以後の全 API が使う。`auth.py` は Firebase の設定に時間がかかるため |
| 2026-12-06 | 本番の `chats` テーブルを、最初の手順ファイルで消す（P-12） | Keigo の決定。練習用で、今後使わないため |
| 2026-12-06 | フロントの Firebase の準備は front 共通が、2-3（`auth.py`）と同じ時期に行う（2-4） | トークンの取り出しは全ページで使う土台のため。ログイン画面そのものは S-07/08 の担当 |

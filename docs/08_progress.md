# 08. 進捗

> ステータス: 運用中
> 最終更新: 2026-12-05 19:07
> 関連: [05_api.md](05_api.md), [06_architecture.md](06_architecture.md)

## 0. 使い方
- **書くのは設計相談チャット**（`docs/` を書けるのがこのチャットだけのため）。作業が終わったら、Keigo が結果を設計相談チャットに伝える
- 「完了」は、**実際に動かして確かめたものだけ**に付ける
- 状態: 未着手 ／ 作業中 ／ 完了 ／ 止まっている ／ 未確認（できているか分からない）

## 1. 今の段階
**Phase 1 疎通確認と Phase 2.5 手元の開発環境は完了**（2026-12-05）。次は Phase 2（共通部分）

| Phase | 内容 | 状態 |
|---|---|---|
| 0 | 設計（01〜06） | ひと通り完了（未決事項は残っている） |
| 1 | 疎通確認 | **完了**（2026-12-05） |
| 2 | 共通部分（`client.ts`, `auth.py`, `errors.py`） | 未着手 |
| 2.5 | 手元の開発環境（Python・Docker の MySQL）と 1-3 | **完了**（2026-12-05）。**ただし変更は未コミット**（P-10） |
| 3 | 最初の1本（A-13 用途の一覧を、DB から画面まで通す） | 未着手。**終わったら `HelloCheck` を消す** |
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

## 3. 見つかった問題

| # | 内容 | 対応案 | 状態 |
|---|---|---|---|
| P-1 | `database.py` が `MYSQL_SOCKET` を必須にしていて、手元の Docker の MySQL につなげなかった | `MYSQL_SOCKET` があればソケット、なければ `MYSQL_HOST`・`MYSQL_PORT` でつなぐ形にした。本番の接続先は変わらないことを back 共通が確認 | **解決**（未コミット） |
| P-2 | `chats.py` は読み込み時に `OpenAI()` を作るため、`OPENAI_API_KEY` がないと API 全体が起動しなかった | chats を外した（6b31d7a） | **解決** |
| P-3 | CORS の設定がなかった | `CORSMiddleware` を足した（1-2, 1-4b） | **解決** |
| P-4 | `/hello` の URL に `/api/v1` が付いていない（05 の決まりは付ける） | 疎通確認は `/hello` のまま。本番の API（Phase 3 から）で付ける | 対応不要（案） |
| P-5 | `docs/` と、フロントの `pages/`・`components/` などが git に入っていなかった | b59d797 でコミットし、main に入った | **解決** |
| P-6 | `POST /chats` が認証なしで公開されていた | chats を外し、Cloud Run で 404 を確認した（1-4b）。**OpenAI の使用量の確認は Keigo が行う**。DB の `chats` テーブルには、これまでの質問と回答が残っている（外からは読めない） | **解決**（使用量の確認待ち） |
| P-7 | 自動デプロイ（Cloud Build のトリガー）の対象は `^hackathon-backend$` ブランチだけ（2026-12-03 に Keigo が画面で確認） | **このままにする**。バックエンドの更新は「main を pull → 取り込む → 直す → `hackathon-backend` に push → 動作確認 → main に PR」の順で行う | **解決**（決定済み） |
| P-8 | Vercel の Preview や、デプロイごとの URL からは、CORS で止められて API を呼べない。Deployments の画面の「Visit」もこの URL を開く | 確認は本番の URL（https://hackathon-tau-khaki.vercel.app）を直接開いて行う。Preview から呼ぶ必要が出たら、そのとき許可の仕方を考える | 対応不要（決定） |
| P-9 | `chats.py`・`Chat` の定義・`openai` が残っていた | 消した。DB の `chats` テーブルは本番の Cloud SQL に残っている（使っていない） | **解決**（未コミット） |
| P-10 | Phase 2.5 の変更（`database.py`, `compose.yaml`, `.env.example` など）が**まだコミットされていない**。作業フォルダは1つで、`hackathon-backend` ブランチにいる。設計相談チャットの docs の変更も同じフォルダに混ざっている | バックの変更をコミットして `hackathon-backend` に push し、Cloud Run で `/hello` が動くことを確認してから main に PR。docs は別のコミットにする | 未対応 |
| P-11 | 手元の MySQL は仮に 8.0。Cloud SQL のバージョンと違うと、手元では動くのに本番で動かないことがある | Keigo が Cloud SQL のバージョンを確認し、`compose.yaml` を合わせる | 要確認（Keigo） |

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

## 5. 決定ログ

| 日付 | 決定事項 | 理由 |
|---|---|---|
| 2026-12-02 | 進捗をこのファイルに記録する。07 は機械学習の設計に空けておく | 進み具合と問題を1か所で見られるようにするため |
| 2026-12-03 | 疎通確認のために DB の処理を外す案はやめる | Cloud Run では DB の設定が入っていて動いているため |
| 2026-12-03 | Cloud Build のトリガーの対象は `hackathon-backend` ブランチのままにする（P-7） | Keigo の決定 |
| 2026-12-04 | 疎通確認は Vercel の本番の URL で行い、CORS で Preview の URL は許可しない（P-8） | 許可する URL を最小にするため。Preview は今は使わない |
| 2026-12-04 | 1-6 は手元の React から Cloud Run の API を呼んで確認する。手元の API（1-3）は Phase 3 の前に回す | 手元に Python と DB の環境がなく、疎通確認に必須ではないため |
| 2026-12-05 | `HelloCheck` は Phase 3 が終わったら消す | 確認用の仮の表示のため。A-13 の表示ができれば疎通の確認は要らなくなる |

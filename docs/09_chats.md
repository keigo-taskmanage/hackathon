# 09. チャットの役割と進捗

> ステータス: 運用中
> 最終更新: 2026-12-12 01:33
> 関連: [08_progress.md](08_progress.md)、ルールの正は `CLAUDE.md`

チャットごとに「何の担当か」「どこで作業するか」「どこまで進んだか」「次に何をするか」を1枚にまとめたもの。
細かい作業の状態は [08](08_progress.md)、役割の決まりは `CLAUDE.md` が正。ずれたらそちらに合わせる。

## 0. 全体（2026-12-08 時点）

- **今は Phase 4（登山の1周）の前半**: 会員登録・ログイン・足の情報の画面と API が本番に出た。本番で会員登録ができた（2026-12-08）
- 次の山: 本物のログインの確認 → 出品（S-12〜S-15・A-31〜A-36）→ 検索・閲覧 → 購入・取引

| 状態の書き方 | 意味 |
|---|---|
| 動いている | 本番で動くことを確かめた |
| 本番に出た | 本番に出たが、本物のログインなどでの確認が残っている |
| 作業中 | 手元で作っている、または一部だけできた |
| 未開始 | チャットをまだ始めていない |

## 1. 決まりを作るチャット

| チャット | 担当（書くもの） | 作業する場所 | 状態 | メモ |
|---|---|---|---|---|
| ① CLAUDE.md 編集 | `CLAUDE.md`・`.claude/` | `/home/keigo/hackathon` | 動いている | 2026-12-07 に「Claude が初めから作り、自分で確かめて報告する」流れに変えた（CLAUDE.md 6章）。**その変更がまだコミットされていない** |
| ② 設計相談 | `docs/`（`07_ml.md` 以外） | `/home/keigo/hackathon` | 動いている | このチャット。08・09 の記録も担当 |
| ②b 機械学習 全体 | `docs/07_ml.md`（全体・0〜1章）・`/home/keigo/hackathon-data/` | `/home/keigo/hackathon` | 動いている | 2026-12-09 に設計相談から分けた。2026-12-11 から機械学習全体の見渡し役。下の3つに作業を渡す |
| ②b 教師あり 1段目（状態予測） | 07 5d 章（案） | `/home/keigo/hackathon` | 保留 | 写真 → 状態 A〜D。履き口の分類（自前 15 足）は正解率 0.23。Keigo の判断で、いったん置いておく。OPEN-M5 |
| ②b 教師あり 2段目（状態 → 価格） | 07 5b・5c 章（案） | `/home/keigo/hackathon` | これから | 状態 → 定価の割合（Samba OG: A 0.82 / B 0.48 / C 0.27 / D 0.18）。LightGBM と表を比べ済み。A-33 への組み込みは back 2.4 |
| ②b 教師なし（靴モデルのグループ分け） | 07 5e 章（案） | `/home/keigo/hackathon` | これから | MerRec の閲覧記録で8グループ。アプリでの出し方（画面・API・テーブル）は設計相談が決める |

## 2. front チャット（`hackathon-frontend/`）

| チャット | 担当 | 作業する場所（ブランチ） | 状態 | できたこと | 次にやること |
|---|---|---|---|---|---|
| front 共通 | 共通の部品・`src/api/` の土台・`App.tsx` | `/home/keigo/hackathon-front`（`front-common`） | 本番に出た | `client.ts`（2-2）、Firebase とトークン（2-4）、ヘッダーのログイン表示（2-5）、HelloCheck の削除（3-7） | ヘッダーの表示をニックネームに替える（A-02 が本番に出たため。03 の 2.4）。本物のログインでの確認 |
| front S-01 ホーム | `HomePage.tsx`（A-13, A-14） | `/home/keigo/hackathon-S01`（`front-S01`） | 作業中 | 用途の一覧を表示（3-6）。「出品する」ボタン（`/sell` へ。03 の S-01 の「出品ボタン」）を作った（build・test は通る。見た目は未確認、まだ main に入っていない） | 「出品する」ボタンを main に入れる。検索バー・状態の選択・「サイズに合う」の切り替え（03 の S-01）が残っていないか確かめる |
| front S-07/08 会員登録・ログイン | `SignupPage.tsx`・`LoginPage.tsx`（A-01, A-02） | `/home/keigo/hackathon-S0708`（`front-S07-08`） | 本番に出た | S-07・S-08（PR #34）。戻り先は `state.from`（03 の 2.3） | **本物のアカウントで会員登録 → ログイン → S-09 へ進む流れを確かめる** |
| front S-09 足の情報 | `/mypage/foot-profile`（A-03〜A-07, A-11） | `/home/keigo/hackathon-S09`（`front-S09`） | 本番に出た | S-09（PR #36） | 本番の A-03〜A-07 とつないで確かめる |
| front S-02 検索結果 | `SearchPage.tsx`（A-21） | `/home/keigo/hackathon-S02`（`front-S02`） | 本番に出た | S-02（PR #49） | 2026-12-08 に開始。OPEN-06・S1・S2 は決めた（03 の S-02、05 の A-21） |
| front S-03 モデル詳細 | `ModelDetailPage.tsx`（A-22） | `/home/keigo/hackathon-S03`（`front-S03`） | 本番に出た | S-03（PR #50） | 2026-12-08 に開始 |
| front S-04 出品詳細 | `ListingDetailPage.tsx`（A-23） | `/home/keigo/hackathon-S04`（`front-S04`） | 本番に出た | S-04（b2c9dd8） | 2026-12-08 に開始 |
| front S-05/06 購入 | `PurchasePage.tsx`（A-41） | `/home/keigo/hackathon-S0506`（`front-S05-06`） | 本番に出た | S-05・S-06（af1551d） | 本番で購入を通しで確かめる |
| front S-10 マイページ | `MyPage.tsx`（A-02, A-03, A-05, A-51, A-52） | `/home/keigo/hackathon-S10`（`front-S10`） | 本番に出た | S-10（8012e34） | A-51・A-52（back 2.6）がまだないので、一覧は本番で出ない |
| front S-11 取引画面 | `/orders/:orderId`（A-42〜A-45） | `/home/keigo/hackathon-S11`（`front-S11`） | 本番に出た | S-11（ecf09f2） | 本番で発送 → 受け取り → フィット報告を確かめる |
| front デザイン | 全画面の見た目（`docs/11_design.md`） | `/home/keigo/hackathon-design`（`front-design`） | 作業中 | ― | 2026-12-09 に開始。CLAUDE.md にはまだ行がない |
| front S-12 出品：モデル選択 | `/sell`（A-11, A-12, A-31） | `/home/keigo/hackathon-S12`（`front-S12`） | 本番に出た | S-12（PR #54） | A-32 は作らない |
| front S-13 出品：詳細入力 | `/sell/details`（A-13, A-14, A-31, A-33, A-34） | `/home/keigo/hackathon-S13`（`front-S13`） | 本番に出た | S-13（PR #55）、部品 ListingForm（PR #58） | |
| front S-14/15 出品完了・編集 | `/sell/done/:listingId`・`/listings/:listingId/edit`（A-23, A-35, A-36） | `/home/keigo/hackathon-S1415`（`front-S14-15`） | 本番に出た | S-14・S-15（66c0f2c） | |

## 3. back チャット（`hackathon-backend/`）

back のチャットは、どれも `/home/keigo/hackathon`（ブランチ `hackathon-backend`）で作業する。**push すると本番の Cloud Run に出る。**

| チャット | 担当 | 状態 | できたこと | 次にやること |
|---|---|---|---|---|
| back 共通 | `main.py`・`errors.py`・`auth.py`・`models.py`・`migrations/` | 動いている | CORS（1-2）、手元の環境（2.5）、`errors.py`（2-1）、Alembic（3-1〜3-3）、`auth.py`・users（2-3）、Phase 4 のテーブルと初期データ（4-0b・4-0d） | 頼まれたときにテーブルを変える。price_evaluations のビューは A-33 の後 |
| back 2.1 会員・足の情報 | A-01〜A-07 | 本番に出た | A-01・A-02、A-03〜A-07（本番でトークンなしなら 401 を確認） | **本物のトークンで確かめる**（front S-07/08・S-09 と一緒に） |
| back 2.2 マスタ | A-11〜A-14 | 動いている | A-11〜A-14、A-12 の `purpose_ids`（4-0c） | なし（データが増えたら確かめる） |
| back 2.3 検索・閲覧 | A-21〜A-23 | 本番に出た | A-21〜A-23（PR #52）。本番で A-21・A-22 の形を確認 | OPEN-06・S1・S2 は決めた。S-02・S-03 を本番で確かめるのに要る。出品のデータ（出品の機能 or 仮のデータ）も要る |
| back 2.4 出品 | A-31・A-33〜A-37 | 本番に出た | A-31・A-33〜A-36 | **6-1**（A-33 を学習したモデルに、item_name・color）→ 6-16（A-37）。08 の 2i |
| back 2.4b AI（2026-12-12 に新しく） | A-32・A-38（`ai.py`、OpenAI） | 未開始 | ― | **6-6**（A-38 状態の判定）→ 6-15（A-32）。CLAUDE.md にはまだ行がない（① に依頼） |
| back 2.5 購入・取引 | A-41〜A-45 | 本番に出た | A-41〜A-45（1aa5c13） | 本番で購入を通しで確かめる |
| back 2.6 マイページ | A-51, A-52 | 未開始 | ― | **次に始める**（S-10 が待っている） |
| back 2.7 機械学習 | A-61 | 未開始 | ― | **6-12**（A-61 おすすめ）。テーマは決まった（02 の ML-02） |

## 4. 気をつけること

- **作業フォルダの取り違え**: `/home/keigo/hackathon` に `hackathon-frontend/src/pages/HomePage.tsx` の未コミットの変更がある（front の変更がバックのフォルダで起きている）。中身を確かめてから、残すか捨てるかを決める
- **コミットの場所を分ける**: `/home/keigo/hackathon` では docs・CLAUDE.md・back の変更が同じフォルダに入る。`git add docs/`、`git add CLAUDE.md .claude/`、`git add hackathon-backend/` のように分けてコミットする
- **本番で確かめる前に要る設定**: Firebase の承認済みドメイン（08 の P-13）と、Vercel の Firebase の環境変数4つ（06 の4章）

## 5. 決定ログ

| 日付 | 決定事項 | 理由 |
|---|---|---|
| 2026-12-08 | チャットごとの役割と進捗をまとめたこのファイルを作った | チャットが増え、どのチャットがどこまで進んだかを1枚で見られるようにするため（Keigo の依頼） |
| 2026-12-08 | front S-02・S-03 を始めた（作業フォルダは worktree で分ける） | 並行して進めるため |
| 2026-12-08 | back 2.3 を始めた | S-02・S-03 を本番で確かめるため |
| 2026-12-08 | S-02・S-03・back 2.3 が本番に出た | 出品がないので中身のある状態は未確認 |
| 2026-12-08 | 出品の4チャット（back 2.4・S-12・S-13・S-14/15）を始めた | 並行して進めるため |
| 2026-12-08 | front S-04 を始めた | A-23 が本番にあるため、出品と並行して進める |
| 2026-12-09 | front S-01 の作業場所を `/home/keigo/hackathon-S01` にした。ホームに「出品する」ボタンを置いた | front S-01 の報告 |
| 2026-12-09 | front S-10 を始めた | Keigo の依頼 |
| 2026-12-09 | ②b 機械学習 設計の行を足した。購入・取引・マイページの状態を更新した | CLAUDE.md の更新（3.4b）と、main に入った作業に合わせるため |
| 2026-12-09 | front デザインの行を足した | 11_design.md に沿って全画面の見た目を直すため |
| 2026-12-11 | 機械学習のチャットを4つ（全体・教師あり1段目・教師あり2段目・教師なし）に分けた。担当の章は案（CLAUDE.md に書くまで） | Keigo の決定（②b からの依頼） |
| 2026-12-12 | back 2.4b AI（A-32・A-38）を足した。Phase 6 の次の作業を各行に書いた（08 の 2i） | Keigo の決定（状態の判定を OpenAI で入れる。出品の back 2.4 と並行して作るため） |

# back 共通 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 04_database.md | 1〜2章（テーブルの一覧・ER 図）、3章の全テーブルと初期データ（集めるデータの形も）、決定ログ | 2026-12-12 01:33 |
| 05_api.md | 0〜1章（前提・共通のルール）、3章の A-01・A-11〜A-14、決定ログ | 2026-12-12 02:44 |
| 06_architecture.md | 3〜5章（リポジトリの構成・開発環境と本番環境・デプロイと DB の変更の流れ）、決定ログ | 2026-12-12 01:33 |
| 08_progress.md | 1〜3b章（今の段階・Phase 1〜4 の準備の作業・見つかった問題・運用メモ）、決定ログ | 2026-12-12 10:13 |

- 読んだ日時: 2026-12-04（`front-common` ブランチの作業ツリー。08 は未コミットの変更を含む）
- 06 は 4章も読んだ（CORS を「環境ごとに変える設定」に挙げているため）
- 08 を読み直した日時: 2026-12-04（11:48 の更新。1-2・1-4b 完了、1-3 は Phase 2.5「手元の開発環境」へ移動、P-9「openai と chats.py の削除」を追加。back 共通の次の作業に影響: Phase 2 か 2.5 のどちらから始めるかを Keigo に確認）
- 2026-12-05 に読み直した（15:13 の更新）。04・05: OPEN-D7 が決まり、size_label と size_cm（DECIMAL(4,1)）の両方を持つ。寸法は cm の小数。05 1.6 の「足の長さ」も同じ。08: Phase 1 完了、次は Phase 2 と 2.5。手元の開発環境づくり（Phase 2.5）への影響はなし。size_cm はテーブルを作るとき（models.py）に反映する
- 2026-12-05 19:22 に読み直した（19:07 の更新）。06: 4章に DB の環境変数の名前（本番 MYSQL_SOCKET／手元 MYSQL_HOST・MYSQL_PORT）と手元の環境を書いた。08: 1-3・Phase 2.5 完了。どちらも back 共通の実装を記録したもので、作業への影響はなし
- 2026-12-06 に読み直した（20:48 の更新）。08: Phase 2 は errors.py → client.ts → auth.py の順（決定ログ）。2b章 2-1 に errors.py の確認の目安。1.7 にない場合（405 など）は code を自分で決めずに設計相談へ報告する。P-11（MySQL のバージョン確認）を追加。errors.py の作業はこれに沿って行う
- 2026-12-06 に読み直した（20:56 の更新）。05 1.7: 405 METHOD_NOT_ALLOWED を追加、VALIDATION_ERROR の message に項目名を入れることを明記（back 共通の提案）。08 2-1 の確認の目安に POST /hello → 405 METHOD_NOT_ALLOWED を追加。errors.py に反映する
- 2026-12-06 に読み直した（05 21:20・08 21:22 の更新）。05 1.8: バックの routers は URL の先頭に /api/v1 を付ける（/hello は付けない）、フロントだけの code（NETWORK_ERROR・UNKNOWN_ERROR）。08: 2-1 完了、2-2 作業中。Phase 3 の準備（/api/v1 の付け方）に影響あり＝ 05 1.8 に従う
- 2026-12-06 に読み直した（04 21:47・05 21:45・06 21:45・08 21:47 の更新、CLAUDE.md も）。back 共通の提案が反映された: Alembic で起動時に DB を最新にし create_all をやめる（06 5章）、purposes（id 1〜6 固定）・condition_ranks（A〜D、description は仮に「未決」）の初期データを手順ファイルで入れる、chats テーブルを最初の手順ファイルで消す（04、P-12）、/api/v1 は main.py でまとめて付ける（05 1.8）。08 2c章 3-1〜3-3 が back 共通の作業。消す手順を含むので push の前に Keigo に中身を見せる（3-5）。CLAUDE.md: alembic.ini・migrations/・errors.py・compose.yaml が back 共通の担当、テーブルを足すのは必ず back 共通
- 2026-12-07 に読み直した（04 18:53・05 18:18・06 15:47・08 19:09 の更新）。04: shoe_models の purpose_id をやめて model_purposes で結ぶ（D10）、size_charts に size_cm、listings に purchase_year、foot_width は normal/wide、初期データは models.csv・size_charts.csv（`migrations/data/`）から作る。→ back 共通の次の作業は 4-0b（列を消すので push 前に Keigo が確認）と 4-0d。05: A-12 の purpose_ids が配列など（back 共通の作業への直接の影響なし）。06: 本番の MySQL は 8.0.46（P-11 解決、compose.yaml は変更なし）。08: Phase 3 完了、Firebase を追加済み（2-2b）、2d章（4-0a〜4-0d）、3b章の運用メモ（`git add` はフォルダを指定する）。2-3 のメモに「Cloud Run の権限の設定が要る」とあるが、確かめたところトークンの確認だけなら要らなかった（設計相談へ報告する）
- 2026-12-07 に読み直した（04 19:24・05 19:24・06 19:10・08 19:24 の更新）。05 1.1: トークンと会員の状態ごとの扱いの表（back 共通の提案）。A-01 の前は 403 `USER_NOT_REGISTERED`（1.7 に前からあった）、get_optional_user は正しくないトークンなら 401・A-01 の前はゲスト。A-01 の nickname は 1〜50 文字。→ auth.py を `USER_NOT_REGISTERED` に直した。04: users の列の長さ（firebase_uid 128・email 255・nickname 50）を、作った値に合わせて記載。06: フロントの Firebase の環境変数（back には影響なし）。08: 2-3 は作業中（本番は未確認）、4-0b に「users だけ先に作った」
- 2026-12-08 に読み直した（04 08:51・05 08:51・08 08:50 の更新）。04: shoe_models.image_url を NULL 可、size_charts.csv は size_label を全部 cm にし、足長は foot_length の1列、min・max は back 共通が手順ファイルで計算（次のサイズの足長 − 0.1、いちばん大きいサイズは + 0.4）、Caravan・mont-bell はブランド共通の表。05: image_url が null のことがある、例のサイズを cm に。08: 4-0a の CSV がそろった（`/home/keigo/hackathon-data/`）。→ 4-0b・4-0d をこの決まりで作った
- 2026-12-08 に読み直した（04・05・08 の 08:59 の更新）。05 A-34 に文字の長さの上限（4-0b の列の長さに合わせた。入力のチェックは back 2.4）。04: price_evaluations のビューは、価格の評価を集計するときに back 共通が作る。作業への影響なし（4-0b・4-0d はコミット済みの 7101037 のまま）
- 2026-12-08 に読み直した（05・06・08 の 22:52 の更新）。06 4章: 画像のバケットは手元と本番で1つ、名前は環境変数 GCS_BUCKET_NAME、手元からは gcloud の ADC でつなぐ。08 の 4-9 が back 共通（google-cloud-storage と GCS_BUCKET_NAME）。05: A-31 の写真の決まり、A-32 は最初の1周では作らないなど（back 共通への影響なし）
- 2026-12-09 に読み直した（04・05・08 の 17:28 の更新）。04: purposes に 7 街歩き、brands に asics・New Balance、reference_shoes に model_id（NULL 可）。街歩きのモデルとサイズ表は models_town.csv・size_charts_town.csv で別に入れる（adidas・NIKE のブランド共通の表は新しいほうで置き換える）。fit_reports の length_fit・width_fit は5段階（列は文字列のままでよい）。→ 手順ファイル 4cc282b43528 を作った
- 2026-12-09 に読み直した（08 の 17:52 の更新）。5-1: 街歩きの CSV がそろった（36モデル・71行、足長は全部空欄）。5-2 が back 共通。→ 手順ファイル a1493bbd0c0d で入れ、adidas・NIKE のブランド共通の表を置き換えた
- 2026-12-11 に読み直した（04・05・06・08 の 12:26 の更新）。04: shoe_models に retail_price_jpy（NULL 可）・is_verified、model_code を NULL 可、listings に item_name（200）・color（50）、model_clusters・model_cluster_weights を足す。05: AI は OpenAI、A-32・A-37・A-61 を作る、AI_UNAVAILABLE。08: 5-7（上のテーブルの変更）が back 共通、5-6 で Keigo が定価を集める
- 2026-12-12 に読み直した（04・05・06 は 01:33、08 は 01:41）。04: 街歩き 36 モデルの image_url にバケットの `models/<ブランド>_<型番>.jpg` を入れる（6-20）。05: A-38 を足し、A-32・A-38 は back 2.4b（ai.py）。06: OPENAI_API_KEY（Cloud Run にある）、バケットに models/。08: 2i の 6-5・6-10・6-20 が back 共通。07_ml H-3（グループの CSV の形）も読んだ
- 2026-12-12 に読み直した（05 は 02:44: A-38 の reason を 100 文字に切る。08 は 02:48: 6-9 完了、次は 6-10）。back 共通の作業への影響なし
- 2026-12-12 に 08 を読み直した（07:52）。6-19 完了（モデルの画像 36 枚がバケットに入った）。次は 6-20
- 2026-12-12 に 08 を読み直した（10:13）。デモの出品は手順ファイルでまとめて入れる（6-23、3c 章「デモの出品」、docs/report/demo_listings.csv の 19 件）

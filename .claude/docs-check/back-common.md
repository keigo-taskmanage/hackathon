# back 共通 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 04_database.md | 1〜2章（テーブルの一覧・ER 図）、3章の purposes・condition_ranks と初期データ、決定ログ | 2026-12-06 21:47 |
| 05_api.md | 0〜1章（前提・共通のルール）、決定ログ | 2026-12-06 21:45 |
| 06_architecture.md | 3〜5章（リポジトリの構成・開発環境と本番環境・デプロイと DB の変更の流れ）、決定ログ | 2026-12-06 21:45 |
| 08_progress.md | 1〜3章（今の段階・Phase 1〜3 の作業・見つかった問題）、決定ログ | 2026-12-06 21:47 |

- 読んだ日時: 2026-12-04（`front-common` ブランチの作業ツリー。08 は未コミットの変更を含む）
- 06 は 4章も読んだ（CORS を「環境ごとに変える設定」に挙げているため）
- 08 を読み直した日時: 2026-12-04（11:48 の更新。1-2・1-4b 完了、1-3 は Phase 2.5「手元の開発環境」へ移動、P-9「openai と chats.py の削除」を追加。back 共通の次の作業に影響: Phase 2 か 2.5 のどちらから始めるかを Keigo に確認）
- 2026-12-05 に読み直した（15:13 の更新）。04・05: OPEN-D7 が決まり、size_label と size_cm（DECIMAL(4,1)）の両方を持つ。寸法は cm の小数。05 1.6 の「足の長さ」も同じ。08: Phase 1 完了、次は Phase 2 と 2.5。手元の開発環境づくり（Phase 2.5）への影響はなし。size_cm はテーブルを作るとき（models.py）に反映する
- 2026-12-05 19:22 に読み直した（19:07 の更新）。06: 4章に DB の環境変数の名前（本番 MYSQL_SOCKET／手元 MYSQL_HOST・MYSQL_PORT）と手元の環境を書いた。08: 1-3・Phase 2.5 完了。どちらも back 共通の実装を記録したもので、作業への影響はなし
- 2026-12-06 に読み直した（20:48 の更新）。08: Phase 2 は errors.py → client.ts → auth.py の順（決定ログ）。2b章 2-1 に errors.py の確認の目安。1.7 にない場合（405 など）は code を自分で決めずに設計相談へ報告する。P-11（MySQL のバージョン確認）を追加。errors.py の作業はこれに沿って行う
- 2026-12-06 に読み直した（20:56 の更新）。05 1.7: 405 METHOD_NOT_ALLOWED を追加、VALIDATION_ERROR の message に項目名を入れることを明記（back 共通の提案）。08 2-1 の確認の目安に POST /hello → 405 METHOD_NOT_ALLOWED を追加。errors.py に反映する
- 2026-12-06 に読み直した（05 21:20・08 21:22 の更新）。05 1.8: バックの routers は URL の先頭に /api/v1 を付ける（/hello は付けない）、フロントだけの code（NETWORK_ERROR・UNKNOWN_ERROR）。08: 2-1 完了、2-2 作業中。Phase 3 の準備（/api/v1 の付け方）に影響あり＝ 05 1.8 に従う
- 2026-12-06 に読み直した（04 21:47・05 21:45・06 21:45・08 21:47 の更新、CLAUDE.md も）。back 共通の提案が反映された: Alembic で起動時に DB を最新にし create_all をやめる（06 5章）、purposes（id 1〜6 固定）・condition_ranks（A〜D、description は仮に「未決」）の初期データを手順ファイルで入れる、chats テーブルを最初の手順ファイルで消す（04、P-12）、/api/v1 は main.py でまとめて付ける（05 1.8）。08 2c章 3-1〜3-3 が back 共通の作業。消す手順を含むので push の前に Keigo に中身を見せる（3-5）。CLAUDE.md: alembic.ini・migrations/・errors.py・compose.yaml が back 共通の担当、テーブルを足すのは必ず back 共通

# back 2.2 マスタ の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 04_database.md | 3章の brands・shoe_models・purposes・condition_ranks と「初期データ（固定のマスタ）」、未決事項、決定ログ | 2026-12-06 21:47 |
| 05_api.md | 0〜1章（前提・共通のルール）、2.2・2.8 の A-11〜A-14、3章の「A-11〜A-14 マスタ」、未決事項、決定ログ | 2026-12-06 22:33 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方） | 2026-12-06 21:45 |
| 08_progress.md | （参考）1章の Phase の表、2c章（Phase 3 の作業。3-4 が back 2.2 の担当） | 2026-12-06 22:42 |

- 読んだ日時: 2026-12-06 22:16（`hackathon-backend` ブランチの作業ツリー。back 共通の未コミットの変更 ＝ models.py の Purpose・ConditionRank、migrations/、main.py の V1_ROUTERS を含む）
- 2026-12-06 に読み直した（05 22:33・08 22:42 の更新）。05 2.2: A-12 は、ないブランドの ID なら 404 `NOT_FOUND`、モデルが0件なら `[]`（back 2.2 の提案どおり）。08: 3-4・3-5 完了（本番で A-13・A-14 が動いた。brands・shoe_models のテーブルもできた。main への PR はまだ）。A-11・A-12 の作業はこれに沿って行う

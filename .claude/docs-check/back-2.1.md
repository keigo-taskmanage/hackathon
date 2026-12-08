# back 2.1 会員・足の情報 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 04_database.md | 3章の users・foot_profiles・reference_shoes、初期データ、未決事項、決定ログ | 2026-12-08 08:59 |
| 05_api.md | 0〜1章（前提・共通のルール）、2.1・2.8 の A-01〜A-07、3章の「A-01〜A-07 会員・足の情報」、未決事項、決定ログ | 2026-12-08 08:59 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方） | 2026-12-07 19:10 |
| 08_progress.md | （参考）1章の Phase の表、2b の 2-3、2d（Phase 4 の準備） | 2026-12-07 19:51 |

- 読んだ日時: 2026-12-07（`hackathon-backend` ブランチの作業ツリー）
- 読んだ時点のコード: `models.py` に User はあるが、FootProfile・ReferenceShoe はまだない（4-0b で back 共通が作る）。`auth.py`（get_current_user・get_firebase_claims）はある
- 2026-12-08 に読み直した（04・05 の 08:51 の更新）。shoe_models.image_url を NULL 可、size_label を cm にそろえた、A-21・A-22 の image_url は null あり。users・foot_profiles・reference_shoes と A-01〜A-07 には影響なし
- 2026-12-08 09:02 に読み直した（04・05 の 08:59 の更新）。A-34 の文字の長さ・listings の列の長さで、A-01〜A-07 には影響なし。A-03〜A-07 は back 共通の 7101037（foot_profiles・reference_shoes・size_charts）の上に作った

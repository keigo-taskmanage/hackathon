# back 2.1 会員・足の情報 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 04_database.md | 3章の users・foot_profiles・reference_shoes、初期データ、未決事項、決定ログ | 2026-12-12 01:33 |
| 05_api.md | 0〜1章（前提・共通のルール）、2.1・2.8 の A-01〜A-07、3章の「A-01〜A-07 会員・足の情報」、未決事項、決定ログ | 2026-12-12 01:33 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方） | 2026-12-12 01:33 |
| 08_progress.md | （参考）2i の 6-11、3c（Phase 6 の進め方） | 2026-12-12 01:41 |

- 読んだ日時: 2026-12-07（`hackathon-backend` ブランチの作業ツリー）
- 読んだ時点のコード: `models.py` に User はあるが、FootProfile・ReferenceShoe はまだない（4-0b で back 共通が作る）。`auth.py`（get_current_user・get_firebase_claims）はある
- 2026-12-08 に読み直した（04・05 の 08:51 の更新）。shoe_models.image_url を NULL 可、size_label を cm にそろえた、A-21・A-22 の image_url は null あり。users・foot_profiles・reference_shoes と A-01〜A-07 には影響なし
- 2026-12-08 09:02 に読み直した（04・05 の 08:59 の更新）。A-34 の文字の長さ・listings の列の長さで、A-01〜A-07 には影響なし。A-03〜A-07 は back 共通の 7101037（foot_profiles・reference_shoes・size_charts）の上に作った
- 2026-12-12 に読み直した（04・05・06 の 01:33、08 の 01:41）。A-01〜A-07 に関わるのは 12-09 の「reference_shoes に model_id、A-05・A-06 に model_id・model_name」だけ（6-11 で作った）。06 はバケット・OpenAI の話で影響なし

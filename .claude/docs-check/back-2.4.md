# back 2.4 出品 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 05_api.md | 0〜1章（前提・共通のルール）、2.4・2.8、3章の A-31〜A-36、未決事項、決定ログ | 2026-12-08 22:52 |
| 04_database.md | 1章、3章の listings・listing_images・condition_ranks・price_evaluations、未決事項、決定ログ | 2026-12-08 08:59 |
| 02_requirements.md | 5章（出品時の入力項目）、6章（状態のランク） | 2026-12-08 18:05 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方）、4章（環境変数 GCS_BUCKET_NAME） | 2026-12-08 22:52 |
| 08_progress.md | （参考）4-9 は back 共通、4-10 が back 2.4 | 2026-12-08 22:52 |

- 読んだ日時: 2026-12-08 23:05（`hackathon-backend` ブランチの作業ツリー）
- 今のバック: models.py に Listing・ListingImage がある。routers は hello・masters・users・search。listings.py はまだない
- requirements.txt には google-cloud-storage がすでに入っていて、.venv にも入っている（3.17.3）。`GCS_BUCKET_NAME` を読むコードはまだない（4-9）。手元の `.env` に `GCS_BUCKET_NAME` の行はない
- Keigo からの指示（2026-12-08）: A-32 は作らない。A-33〜A-36 から作る。コミットは自分のファイルだけを git add する

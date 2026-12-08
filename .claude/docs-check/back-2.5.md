# back 2.5 購入・取引 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 05_api.md | 0〜1章（前提・共通のルール）、2.5・2.8、3章の A-41〜A-45、未決事項、決定ログ | 2026-12-09 00:10 |
| 04_database.md | 3章の orders・listings・fit_reports・foot_profiles、4章「設計のポイント」1・2、未決事項、決定ログ | 2026-12-09 00:10 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方） | 2026-12-08 22:52 |
| 02_requirements.md | （参考）F-13・F-14、決定ログ 2026-12-09（OPEN-09） | 2026-12-09 00:10 |
| 08_progress.md | （参考）4-15 が back 2.5（未着手） | 2026-12-09 00:30 |

- 読んだ日時: 2026-12-09（`hackathon-backend` ブランチの作業ツリー）
- 今のバック: models.py に Order・FitReport・FootProfile・Listing がある。routers は hello・masters・users・search・listings。orders.py（routers / services / repositories）はまだない
- 使えそうなほかのチャットの関数（import だけ）: `repositories/search.py` の `find_thumbnails`、`find_images`、`find_model_with_brand`。`repositories/users.py` の `find_foot_profile`。`repositories/listings.py` の `find_listing_for_update`
- Keigo からの指示（2026-12-09）: A-41〜A-45 を作る。コミットは自分のファイルだけを git add する

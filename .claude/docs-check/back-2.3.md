# back 2.3 検索・閲覧 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 04_database.md | 1〜2章、3章の shoe_models・model_purposes・size_charts・purposes・condition_ranks・listings・listing_images・price_evaluations、4章、未決事項、決定ログ | 2026-12-08 08:59 |
| 05_api.md | 0〜1章（前提・共通のルール）、2.3・2.8、3章の A-21〜A-23、未決事項、決定ログ | 2026-12-08 18:21 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方） | 2026-12-07 19:10 |
| 08_progress.md | （参考）4-7 が back 2.3 の担当 | 2026-12-08 18:38 |

- 読んだ日時: 2026-12-08（`hackathon-backend` ブランチの作業ツリー）
- 今のバック: models.py に SizeChart・Listing・ListingImage などのテーブルはある。routers は hello・masters・users だけ（search.py はまだない）。auth.py に get_optional_user がある
- Keigo からの補足（2026-12-08）: 仮の出品は手元の Docker の MySQL にだけ入れ、migrations/ は作らない。/models/search を /models/{id} より上に書く

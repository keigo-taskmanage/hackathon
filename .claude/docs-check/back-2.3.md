# back 2.3 検索・閲覧 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 04_database.md | 1〜2章、3章の shoe_models・model_purposes・size_charts・purposes・condition_ranks・listings・listing_images・price_evaluations、4章、未決事項、決定ログ | 2026-12-12 01:33 |
| 05_api.md | 0〜1章（前提・共通のルール）、2.3・2.8、3章の A-21〜A-23、未決事項、決定ログ | 2026-12-12 01:33 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方） | 2026-12-12 01:33 |
| 08_progress.md | （参考）4-7、2i の 6-3、3c 章 | 2026-12-12 01:41 |
| 03_screens.md | （参考）決定ログだけ。back 2.3 の読む場所ではない | 2026-12-08 22:47 |

- 読んだ日時: 2026-12-08（`hackathon-backend` ブランチの作業ツリー）
- 今のバック: models.py に SizeChart・Listing・ListingImage などのテーブルはある。routers は hello・masters・users だけ（search.py はまだない）。auth.py に get_optional_user がある
- Keigo からの補足（2026-12-08）: 仮の出品は手元の Docker の MySQL にだけ入れ、migrations/ は作らない。/models/search を /models/{id} より上に書く
- 2026-12-08 に読み直した（05 22:47・03 22:47 の更新）。05 A-23: 削除した出品も 404 にせず `status: "deleted"` で返す（back 2.3 の提案どおり。今の作りのまま、コードの変更はなし）。03 は back 2.3 の読む場所ではないが、決定ログだけ見た（S-04 で削除済みの出品の表示を決めた。バックへの影響なし）
- 2026-12-12 に読み直した（04・05・06 01:33、08 01:41 の更新）。影響があるのは A-23 だけ: item_name・color（listings）と is_model_verified（shoe_models.is_verified。「その他」は null）を足す（6-3）。06 の変更（OpenAI・バケットの models/）、04 の image_url は 2.3 のコードの変更なし

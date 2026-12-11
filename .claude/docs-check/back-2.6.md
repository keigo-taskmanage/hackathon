# back 2.6 マイページ の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 05_api.md | 0〜1章（前提・共通のルール、1.4 ページ分け）、2.6・2.8、3章の A-51 / A-52、未決事項、決定ログ | 2026-12-09 01:49 |
| 04_database.md | 3章の listings・orders・listing_images、決定ログ | 2026-12-09 00:10 |
| 06_architecture.md | 3章（リポジトリの構成・3層の分け方） | 2026-12-08 22:52 |

- 読んだ日時: 2026-12-09（`hackathon-backend` ブランチの作業ツリー）
- 今のバック: routers は hello・masters・users・search・listings・orders。mypage.py（routers / services / repositories）はまだない
- 使えそうなほかのチャットの関数（import だけ）: `repositories/search.py` の `find_thumbnails`。schemas の `UtcDatetime`・`OrderStatus`（2.5）、`ConditionRankValue`
- front の `src/api/mypage.ts`（origin/main）: `MyListingsParams`（status・page・per_page）、`MyListingItem`、`MyOrdersParams`、`MyOrderItem`。`thumbnail_url` は null あり
- Keigo からの指示（2026-12-09）: A-51・A-52 を作る。A-51 は status なしなら on_sale と sold（deleted は返さない）、新しい順。order_id・order_status は売れていなければ null。A-52 は purchased_at の新しい順。コミットは自分のファイルだけを git add する

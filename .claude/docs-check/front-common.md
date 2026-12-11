# front 共通 の docs 確認記録

| docs | 読んだ場所 | 読んだときの最終更新 |
|---|---|---|
| 03_screens.md | 1〜3章、決定ログ（12-11 S-12 タグ読み取り、12-12 S-13 履き口の写真） | 2026-12-12 01:33 |
| 05_api.md | 0〜1章（1.2 AI は OpenAI・503 AI_UNAVAILABLE、1.7、1.8 `ai.ts` は front 共通）、2.4b、2.8、3章 A-32・A-38、決定ログ | 2026-12-12 01:33 |
| 06_architecture.md | 決定ログ（OpenAI のキーはバックだけ。フロントの環境変数は変わらない） | 2026-12-12 01:33 |
| 08_progress.md | 2i の 6-7（ai.ts）、決定ログ | 2026-12-12 01:41 |

- 読んだ日時: 2026-12-12（6-7 を始める前）
- 影響: 6-7 が front 共通の作業。`src/api/ai.ts` に A-32 `recognizeSizeTag`・A-38 `predictCondition` と型を書く。503 `AI_UNAVAILABLE` は ApiError のまま投げ、画面側（S-09・S-12・S-13）で手で選ぶ形に戻す
- docs の最新は、設計相談チャットが書いている `~/hackathon/docs/`（まだコミットされていないことがある）。front の作業フォルダ `~/hackathon-front/docs/` は git に入った分だけなので古いことがある。確認は `~/hackathon/docs/` で行う

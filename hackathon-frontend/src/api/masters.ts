// 2.2 マスタ（A-11〜A-14、選択肢の取得）を呼ぶ関数（docs/05 2.2・2.8・3章）
// どれもログイン不要で、ページ分けせずに配列を返す（docs/05 1.4）
// 各ページのチャットが、自分の担当の API の関数をここに足す（CLAUDE.md 3.5）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";

// A-13 の1件分。項目名は JSON のまま snake_case で書く（docs/05 1.5）
export type PurposeResponse = {
  purpose_id: number;
  name: string;
};

// A-13 用途の一覧（ホームの用途の選択肢など）。/api/v1 は apiFetch が付ける
export function getPurposes() {
  return apiFetch<PurposeResponse[]>("/purposes");
}

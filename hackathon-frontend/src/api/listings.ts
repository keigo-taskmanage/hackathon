// 2.4 出品（A-31〜A-36）を呼ぶ関数（docs/05 2.4・2.8・3章）
// S-12・S-13・S-14/15 のチャットが、それぞれ自分の担当の関数をここに足す（CLAUDE.md 3.5）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";

// ---- S-12 出品：モデル選択 ----

// A-31 で送れる画像（docs/05 3章）。画面で先に確かめるために使う
export const IMAGE_TYPES = ["image/jpeg", "image/png"];
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024; // 1枚 10MB まで

// A-31 の返る値。url はそのままブラウザで開ける
export type ImageUploadResponse = {
  url: string;
};

// A-31 画像のアップロード（ログイン必要）。1回に1枚、multipart の file で送る
// FormData を body に入れると、apiFetch は Content-Type を付けない（ブラウザが付ける）
export function uploadImage(file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<ImageUploadResponse>("/images", { method: "POST", body: form });
}

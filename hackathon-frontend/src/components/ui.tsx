// 全画面で共通の小さな部品（docs/11 1.2 の C-06〜C-10）
// 見た目は styles/ui.css。文言は使う側（各ページ）がそのまま渡す
import { ReactNode } from "react";
import { Link } from "react-router-dom";

// C-10 ページ全体。width で最大幅を選ぶ
//   wide: 1280px（S-01〜04・S-10） / form: 720px（購入・足の情報・取引・出品） / auth: 440px（会員登録・ログイン）
type PageProps = {
  width: "wide" | "form" | "auth";
  children: ReactNode;
};

export function Page({ width, children }: PageProps) {
  return <main className={`page page-${width}`}>{children}</main>;
}

// C-06 読み込み中。藍色のくるくると「読み込み中…」
export function Loading({ children = "読み込み中…" }: { children?: ReactNode }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

// C-07 エラー文（枠あり）。見出しの直下に全幅で出す
export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p className="error-box" role="alert">
      {children}
    </p>
  );
}

// C-08 戻るリンク。左の「←」は飾り（読み上げない）
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="back-link">
      <span aria-hidden="true">←</span>
      {children}
    </Link>
  );
}

// C-09 写真なし枠。className で大きさ・比率を決める（例: 4:3 の枠なら card-photo）
export function NoPhoto({ label = "画像なし", className = "" }: { label?: string; className?: string }) {
  return <div className={`no-photo ${className}`.trim()}>{label}</div>;
}

// 疎通確認用の仮の部品（docs/08_progress.md の 1-5）
// バックエンドの /hello を呼び、返ってきた文字を画面に出す。Phase 1 が終わったら消す
import { useEffect, useState } from "react";

// API の送り先（例: https://〜.run.app）。最後に / は付けない
// 手元では .env.development.local、Vercel では管理画面の設定から読み込まれる
const API_URL = process.env.REACT_APP_API_URL;

// /hello が返すデータの形: {"message": "Hello World! ..."}
type HelloResponse = {
  message: string;
};

function HelloCheck() {
  // 成功したときの文字。まだ返事が来ていない間は null
  const [message, setMessage] = useState<string | null>(null);
  // 失敗したときの説明。失敗していなければ null
  const [error, setError] = useState<string | null>(null);

  // [] を渡すと、この部品が画面に出たときに1回だけ動く
  useEffect(() => {
    async function loadHello() {
      if (!API_URL) {
        setError("REACT_APP_API_URL が設定されていません");
        return;
      }
      try {
        const res = await fetch(`${API_URL}/hello`);
        // fetch は 404 や 500 でも失敗扱いにならないので、自分で確かめる
        if (!res.ok) {
          throw new Error(`サーバーがエラーを返しました（${res.status}）`);
        }
        const data: HelloResponse = await res.json();
        setMessage(data.message);
      } catch (e) {
        if (e instanceof TypeError) {
          // ブラウザが通信そのものを止めたとき（URL の間違い・API が止まっている・CORS の設定がない）
          setError("API に接続できません（URL・API が動いているか・CORS を確認）");
        } else if (e instanceof Error) {
          setError(e.message);
        } else {
          setError("予期しないエラー");
        }
      }
    }
    loadHello();
  }, []);

  // 3つの状態（失敗・読み込み中・成功）で表示を変える
  let result: string;
  if (error !== null) {
    result = `失敗: ${error}`;
  } else if (message === null) {
    result = "読み込み中…";
  } else {
    result = `成功: ${message}`;
  }

  return (
    <div style={{ padding: "8px 16px", background: "#eee", fontSize: "14px" }}>
      <div>API の確認（送り先: {API_URL ?? "未設定"}）</div>
      <div>{result}</div>
    </div>
  );
}

export default HelloCheck;

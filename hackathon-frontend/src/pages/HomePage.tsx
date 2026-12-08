/*
  ホーム
  ここには、
  検索ボタン
  用途選択ボタン
  ブランド選択ボタン
  おすすめ欄(商品が並んでる感じ)
  出品ボタン
  の要素を含む
*/
import { ReactNode, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import hasimoto from "../hasimoto.png";
import { ApiError } from "../api/client";
import { getPurposes, PurposeResponse } from "../api/masters";

function HomePage() {
  // 用途の一覧（A-13）。まだ返事が来ていない間は null
  // （null と空の配列 [] を分けておくと、「読み込み中」と「0件」を区別できる）
  const [purposes, setPurposes] = useState<PurposeResponse[] | null>(null);
  // 失敗したときの説明。失敗していなければ null
  const [error, setError] = useState<string | null>(null);

  // [] を渡すと、この画面が出たときに1回だけ動く
  // （開発中は React の StrictMode がわざと2回動かすので、API も2回呼ばれる。本番では1回）
  useEffect(() => {
    async function loadPurposes() {
      try {
        const data = await getPurposes();
        setPurposes(data);
      } catch (e) {
        // apiFetch は失敗すると必ず ApiError を投げる（docs/05 1.8）
        // 通信できないときも ApiError（code: NETWORK_ERROR）になるので、message をそのまま出せばよい
        if (e instanceof ApiError) {
          setError(e.message);
        } else {
          setError("予期しないエラー");
        }
      }
    }
    loadPurposes();
  }, []);

  // 3つの状態（失敗・読み込み中・成功）で表示を変える
  let purposeList: ReactNode;
  if (error !== null) {
    purposeList = <p>用途を読み込めませんでした（{error}）</p>;
  } else if (purposes === null) {
    purposeList = <p>読み込み中…</p>;
  } else if (purposes.length === 0) {
    purposeList = <p>用途がありません</p>;
  } else {
    purposeList = (
      <ul style={{ listStyle: "none", padding: 0, display: "flex", flexWrap: "wrap", gap: "16px", justifyContent: "center" }}>
        {/* key は React が「どの行がどれか」を見分けるための印。重ならない purpose_id を使う */}
        {purposes.map((purpose) => (
          <li key={purpose.purpose_id}>
            {/* 押したら、その用途で検索した結果（S-02）へ。名前は A-21 のパラメータ purpose_id に合わせる */}
            <Link className="App-link" to={`/search?purpose_id=${purpose.purpose_id}`}>
              {purpose.name}
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="App">
      <header className="App-header">
        <img src={hasimoto} className="hasimotoX" alt="hasimoto" />
        <p>ほしい靴がみつかるぞい</p>
        <p>そんなあ、あなたに</p>
        <Link to="/models/3">モデル3の詳細へ（移動のテスト）</Link>

        {/* 用途の選択肢（docs/03 S-01、docs/08 の 3-6） */}
        <section>
          <h2>用途から探す</h2>
          {purposeList}
        </section>

        {/* 出品ボタン（docs/03 S-01）。押したら S-12（/sell）へ
            ログインが要るかどうかは S-12 が確かめて、未ログインならログインへ送る（docs/03 S-12・2.3）
            画面を移るだけなので <button> ではなく Link を使い、見た目だけボタンにする */}
        <Link
          to="/sell"
          style={{
            margin: "24px 0",
            padding: "12px 32px",
            borderRadius: "8px",
            background: "#61dafb",
            color: "#282c34",
            fontWeight: "bold",
            textDecoration: "none",
          }}
        >
          出品する
        </Link>
      </header>
    </div>
  );
}

export default HomePage;

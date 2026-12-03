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
import { Link } from "react-router-dom";
import hasimoto from "../hasimoto.png";

function HomePage() {
  return (
    <div className="App">
      <header className="App-header">
        <img src={hasimoto} className="hasimotoX" alt="hasimoto" />
        <p>ほしい靴がみつかるぞい</p>
        <p>そんなあ、あなたに</p>
        <Link to="/models/3">モデル3の詳細へ（移動のテスト）</Link>
      </header>
    </div>
  );
}

export default HomePage;

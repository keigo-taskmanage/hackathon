// 全ページ共通のヘッダー
import { Link } from "react-router-dom";

function Header() {
  return (
    <nav style={{ display: "flex", gap: "16px", padding: "8px 16px" }}>
      <Link to="/">ホーム</Link>
      <Link to="/search">検索</Link>
      <Link to="/mypage">マイページ</Link>
      <Link to="/login">ログイン</Link>
    </nav>
  );
}

export default Header;

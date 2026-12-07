// 全ページ共通のヘッダー
// ログイン中は「〇〇 でログイン中」と「ログアウト」、ログインしていないときは「ログイン」を出す（F-02）
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { auth } from "../api/firebase";

function Header() {
  // ログインしている人。ログインしていなければ null
  const [user, setUser] = useState<User | null>(null);
  const navigate = useNavigate();

  // ログイン・ログアウトするたびに Firebase が知らせてくれるので、それを受け取って表示を変える
  // （返ってくる関数は「知らせを止める」もの。ヘッダーが消えるときに呼ばれる）
  useEffect(() => {
    if (!auth) {
      return;
    }
    return onAuthStateChanged(auth, setUser);
  }, []);

  async function handleLogout() {
    if (!auth) {
      return;
    }
    try {
      await signOut(auth);
      navigate("/");
    } catch {
      alert("ログアウトできませんでした。もう一度お試しください");
    }
  }

  return (
    <nav style={{ display: "flex", gap: "16px", padding: "8px 16px", alignItems: "center" }}>
      <Link to="/">ホーム</Link>
      <Link to="/search">検索</Link>
      <Link to="/mypage">マイページ</Link>
      {user ? (
        <>
          <span>{user.email} でログイン中</span>
          <button type="button" onClick={handleLogout}>
            ログアウト
          </button>
        </>
      ) : (
        <Link to="/login">ログイン</Link>
      )}
    </nav>
  );
}

export default Header;

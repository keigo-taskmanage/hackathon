// 全ページ共通のヘッダー
// ログイン中は「〇〇 でログイン中」と「ログアウト」、ログインしていないときは「ログイン」を出す（F-02）
import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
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

  // 今開いているページのナビだけ藍色＋下線にする（docs/11 C-02）
  // NavLink は、今の URL がリンク先と同じなら isActive を true にしてくれる
  const navClass = ({ isActive }: { isActive: boolean }) =>
    isActive ? "site-nav-link is-active" : "site-nav-link";

  // 見た目は docs/11 C-01〜C-05（styles/ui.css の site-header-*）
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <nav className="site-nav" aria-label="メインメニュー">
          {/* end: 「/」はホームのときだけ。付けないと全ページで光ってしまう */}
          <NavLink to="/" end className={navClass}>
            ホーム
          </NavLink>
          <NavLink to="/search" className={navClass}>
            検索
          </NavLink>
          <NavLink to="/mypage" className={navClass}>
            マイページ
          </NavLink>
        </nav>
        <div className="site-header-account">
          {user ? (
            <>
              <span className="site-header-user" title={`${user.email} でログイン中`}>
                {user.email} でログイン中
              </span>
              <button type="button" className="site-header-logout" onClick={handleLogout}>
                ログアウト
              </button>
            </>
          ) : (
            <Link to="/login" className="site-header-login">
              ログイン
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;

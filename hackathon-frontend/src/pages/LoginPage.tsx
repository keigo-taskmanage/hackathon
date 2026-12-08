// S-08 ログイン（docs/03 S-08、docs/05 1.1・A-02）
//
// 流れ:
//   1. Firebase にメールアドレスとパスワードでログインする
//   2. A-02（getMe）で、こちらの会員になっているかを確かめる
//      - 会員なら、ログイン前に見ていた画面へ戻る
//      - 403 USER_NOT_REGISTERED（Firebase にはいるが A-01 がまだ）なら、S-07 のニックネーム入力へ
//      - （まだ）足の情報がなければ S-09 へ。下の TODO
//
// 「ログイン前に見ていた画面」は、ここへ来るときに state で渡してもらう（docs/03 2.3）:
//   navigate("/login", { state: { from: "/listings/3/purchase" } })
//   渡されていなければホームへ戻る
import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import { getMe } from "../api/users";

// ログイン前に見ていた画面の URL を、location.state から取り出す（なければホーム）
// S-07 と S-08 の行き来でも、この値を引き継ぐ
export function getFromPath(state: unknown): string {
  if (state && typeof state === "object" && "from" in state && typeof state.from === "string") {
    return state.from;
  }
  return "/";
}

// Firebase のエラーを、画面に出す日本語にする（S-07 でも使う）
export function toAuthErrorMessage(e: unknown): string {
  if (!(e instanceof FirebaseError)) {
    return "予期しないエラー";
  }
  switch (e.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "メールアドレスかパスワードが違います";
    case "auth/invalid-email":
      return "メールアドレスの形が正しくありません";
    case "auth/email-already-in-use":
      return "このメールアドレスはもう登録されています。ログインしてください";
    case "auth/weak-password":
      return "パスワードは6文字以上にしてください";
    case "auth/too-many-requests":
      return "失敗が続いたので、しばらく待ってからやり直してください";
    case "auth/network-request-failed":
      return "通信できませんでした。ネットワークを確認してください";
    case "auth/unauthorized-domain":
      return "このURLからはログインできません（Firebase の承認済みドメインを確認）";
    default:
      return `ログインに失敗しました（${e.code}）`;
  }
}

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = getFromPath(location.state);

  // 入力欄の中身を覚えておく箱
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // 失敗したときの説明。失敗していなければ null
  const [error, setError] = useState<string | null>(null);
  // 送信中は true。ボタンを押せなくして、2回送られるのを防ぐ
  const [submitting, setSubmitting] = useState(false);

  // ログインボタンを押したときの処理
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // ページの再読み込みを止める
    // 環境変数がそろっていないと auth は null（docs/08 の 2-4）
    if (!auth) {
      setError("ログインの準備ができていません（Firebase の設定がありません）");
      return;
    }
    setError(null);
    setSubmitting(true);

    // 1. Firebase にログインする
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(toAuthErrorMessage(err));
      setSubmitting(false);
      return;
    }

    // 2. こちらの会員かを確かめる（トークンは apiFetch が付ける）
    try {
      await getMe();
      // TODO（S-09 チャットが A-03 getFootProfile・A-05 getReferenceShoes を users.ts に足したら）:
      //   足の情報がない（A-03 が null、または A-05 が空）なら
      //   navigate("/mypage/foot-profile", { replace: true, state: { from } }) にする（docs/03 2.3）
      // replace: 「戻る」でログイン画面に戻ってこないようにする
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "USER_NOT_REGISTERED") {
        // 会員登録の途中でやめた人。ニックネームの入力へ（docs/05 1.1 の表）
        navigate("/signup", { replace: true, state: { from } });
        return;
      }
      // Firebase のログインはできているが、会員情報を確かめられなかった
      setError(err instanceof ApiError ? err.message : "予期しないエラー");
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: "360px", margin: "32px auto", padding: "0 16px" }}>
      <h1>ログイン</h1>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <label>
          メールアドレス
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{ display: "block", width: "100%" }}
          />
        </label>
        <label>
          パスワード
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ display: "block", width: "100%" }}
          />
        </label>
        {error !== null && (
          <p role="alert" style={{ color: "crimson", margin: 0 }}>
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? "ログイン中…" : "ログイン"}
        </button>
      </form>
      <p>
        {/* S-08 ⇔ S-07 を行き来しても、戻り先（from）を引き継ぐ */}
        はじめての方は <Link to="/signup" state={{ from }}>会員登録</Link>
      </p>
    </div>
  );
}

export default LoginPage;

// S-07 会員登録（docs/03 S-07、docs/05 1.1・A-01）
//
// 会員登録は2段階:
//   1. Firebase にメールアドレスとパスワードでアカウントを作る（作るとそのままログイン状態になる）
//   2. A-01（createUser）でニックネームを送り、こちらの会員にする
//
// 1 だけ済んで 2 が終わっていない人（途中で閉じた・2 で失敗した・S-08 から USER_NOT_REGISTERED で来た）は、
// Firebase にログインしたままなので、ニックネームの入力だけを出す
import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import { createUser } from "../api/users";
import { getFromPath, toAuthErrorMessage } from "./LoginPage";

const NICKNAME_MAX = 50; // docs/05 3章 A-01

function SignupPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = getFromPath(location.state);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Firebase にもうログインしているか。確かめ終わるまでは null
  const [signedIn, setSignedIn] = useState<boolean | null>(auth ? null : false);

  // ページを開いた直後は、前回のログインを Firebase が思い出している途中なので、終わるまで待つ
  useEffect(() => {
    if (!auth) return;
    let active = true; // 待っている間に画面を離れたら、何もしない
    auth.authStateReady().then(() => {
      if (active) setSignedIn(auth !== null && auth.currentUser !== null);
    });
    return () => {
      active = false;
    };
  }, []);

  // 登録が終わったら、足の情報の登録（S-09）へ進む（docs/03 2.3。足の情報は必須）
  // 戻り先 from は S-09 に引き継ぎ、S-09 が終わったらそこへ戻してもらう
  const goNext = () => {
    navigate("/mypage/foot-profile", { replace: true, state: { from } });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) {
      setError("会員登録の準備ができていません（Firebase の設定がありません）");
      return;
    }
    const trimmed = nickname.trim();
    if (trimmed.length === 0) {
      setError("ニックネームを入れてください");
      return;
    }
    setError(null);
    setSubmitting(true);

    // 1. Firebase にアカウントを作る（もうログインしていれば飛ばす）
    if (!signedIn) {
      try {
        await createUserWithEmailAndPassword(auth, email, password);
      } catch (err) {
        setError(toAuthErrorMessage(err));
        setSubmitting(false);
        return;
      }
      // ここから先で失敗しても、やり直すときはニックネームだけでよい
      setSignedIn(true);
    }

    // 2. こちらの会員にする（メールアドレスはバックがトークンから取る）
    try {
      await createUser({ nickname: trimmed });
      goNext();
    } catch (err) {
      if (err instanceof ApiError && err.code === "USER_ALREADY_EXISTS") {
        // もう会員になっていた（2回押した・別のタブで済ませた）。そのまま進めてよい
        goNext();
        return;
      }
      setError(err instanceof ApiError ? err.message : "予期しないエラー");
      setSubmitting(false);
    }
  };

  if (signedIn === null) {
    return <p style={{ textAlign: "center" }}>読み込み中…</p>;
  }

  return (
    <div style={{ maxWidth: "360px", margin: "32px auto", padding: "0 16px" }}>
      <h1>会員登録</h1>
      {signedIn && <p>ニックネームを登録すると、会員登録が終わります。</p>}
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {!signedIn && (
          <>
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
              パスワード（6文字以上）
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ display: "block", width: "100%" }}
              />
            </label>
          </>
        )}
        <label>
          ニックネーム（{NICKNAME_MAX}文字まで）
          <input
            type="text"
            required
            maxLength={NICKNAME_MAX}
            autoComplete="nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            style={{ display: "block", width: "100%" }}
          />
        </label>
        {error !== null && (
          <p role="alert" style={{ color: "crimson", margin: 0 }}>
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? "登録中…" : "登録する"}
        </button>
      </form>
      {!signedIn && (
        <p>
          会員の方は <Link to="/login" state={{ from }}>ログイン</Link>
        </p>
      )}
    </div>
  );
}

export default SignupPage;

// S-08 ログイン
import React, { useState } from "react";

function LoginPage() {
  // 入力欄の中身を覚えておく箱
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // ログインボタンを押したときの処理（email と password を使うので、関数の中に置く）
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault(); // ページの再読み込みを止める
    const loginData = { email: email, password: password };
    console.log(loginData); // 今は確認用。あとで Firebase のログインに置き換える
  };

  return (
    <div>
      <h1>このページでログインができます。</h1>
      <form onSubmit={handleSubmit}>
        <input
          type="email"
          placeholder="メールアドレス"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password"
          placeholder="パスワード"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit">ログイン</button>
      </form>
    </div>
  );
}

export default LoginPage;

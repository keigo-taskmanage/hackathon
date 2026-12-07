// ログインの土台（docs/05 1.1、docs/08 の 2-4）
// Firebase を準備し、ログインしている人の ID トークン（通行証）を取り出す
//
// ログイン画面（S-07/08）のチャットは、ここの auth を使う:
//   import { signInWithEmailAndPassword } from "firebase/auth";
//   import { auth } from "./firebase";
//   if (auth) await signInWithEmailAndPassword(auth, email, password);
//
// 設定の値は秘密ではない（ブラウザに届く JS に入るもの）。docs/06 4章の表
//   手元: .env.development.local ／ 本番: Vercel の環境変数
import { initializeApp } from "firebase/app";
import { Auth, getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID,
};

// 4つがそろっているときだけ Firebase を準備する
// （そろっていないまま準備すると、その場でエラーになり、ログインと関係ない画面まで出なくなるため）
const hasConfig = Object.values(firebaseConfig).every((value) => Boolean(value));

export const auth: Auth | null = hasConfig ? getAuth(initializeApp(firebaseConfig)) : null;

if (!hasConfig && process.env.NODE_ENV !== "test") {
  console.warn("Firebase の環境変数（REACT_APP_FIREBASE_〇〇）がそろっていないので、ログインは使えません");
}

// ログインしている人の ID トークンを返す。ログインしていなければ null
export async function getIdToken(): Promise<string | null> {
  if (!auth) {
    return null;
  }
  // ページを開いた直後は、前回のログインを Firebase が思い出している途中なので、終わるまで待つ
  await auth.authStateReady();
  const user = auth.currentUser;
  // getIdToken は、期限（1時間）が近ければ自動で新しいトークンに取り替えてくれる
  return user ? user.getIdToken() : null;
}

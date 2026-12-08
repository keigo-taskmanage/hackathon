// S-14 出品完了（docs/03 S-14）
//
// S-13 で出品できたら /sell/done/:listingId へ来る。API は呼ばず、次の2つへの道を出すだけ
//   出品詳細を見る … /listings/:listingId（S-04）
//   続けて出品する … /sell（S-12）
// ログインが要る画面なので、未ログインなら S-08 へ（docs/03 2.3）
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { auth } from "../api/firebase";

function SellDonePage() {
  const navigate = useNavigate();
  const { listingId } = useParams();
  const [ready, setReady] = useState(false);

  // URL の :listingId が正しい数字か（打ち間違いの URL で変なリンクを出さないため）
  const validId = listingId !== undefined && /^[1-9][0-9]*$/.test(listingId);

  useEffect(() => {
    let active = true; // 待っている間に画面を離れたら、何もしない
    (async () => {
      if (!auth) {
        setReady(true); // Firebase の設定がない手元の環境でも、画面は出す
        return;
      }
      // ページを開いた直後は、前回のログインを Firebase が思い出している途中なので、終わるまで待つ
      await auth.authStateReady();
      if (!active) return;
      if (!auth.currentUser) {
        navigate("/login", { replace: true, state: { from: `/sell/done/${listingId ?? ""}` } });
        return;
      }
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [navigate, listingId]);

  if (!ready) {
    return <p style={{ textAlign: "center" }}>読み込み中…</p>;
  }

  return (
    <div style={{ maxWidth: "480px", margin: "32px auto", padding: "0 16px", textAlign: "center" }}>
      <h1>出品が完了しました</h1>
      <p>買い手が見つかるまで、出品中として表示されます。</p>
      <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "24px" }}>
        {validId && <Link to={`/listings/${listingId}`}>出品詳細を見る</Link>}
        <Link to="/sell">続けて出品する</Link>
      </div>
    </div>
  );
}

export default SellDonePage;

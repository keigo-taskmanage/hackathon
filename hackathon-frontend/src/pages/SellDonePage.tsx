// S-14 出品完了（docs/03 S-14）
//
// S-13 で出品できたら /sell/done/:listingId へ来る。API は呼ばず、次の2つへの道を出すだけ
//   出品詳細を見る … /listings/:listingId（S-04）
//   続けて出品する … /sell（S-12）
// ログインが要る画面なので、未ログインなら S-08 へ（docs/03 2.3）
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { auth } from "../api/firebase";
import { Loading, Page } from "../components/ui";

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
    return (
      <Page width="form">
        <Loading />
      </Page>
    );
  }

  // S-06（購入完了）と同じ形（docs/11 S-14）
  return (
    <Page width="form">
      <div className="panel done-panel">
        <span className="done-icon" aria-hidden="true">✓</span>
        <h1 className="h1 mb-0">出品が完了しました</h1>
        <p className="text text-secondary done-text">買い手が見つかるまで、出品中として表示されます。</p>
        <div className="done-actions">
          {validId && (
            <Link to={`/listings/${listingId}`} className="btn btn-primary">
              出品詳細を見る
            </Link>
          )}
          <Link to="/sell" className="btn btn-secondary">
            続けて出品する
          </Link>
        </div>
      </div>
    </Page>
  );
}

export default SellDonePage;

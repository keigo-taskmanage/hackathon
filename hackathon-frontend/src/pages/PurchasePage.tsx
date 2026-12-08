// S-05 購入確認 / S-06 購入完了（docs/03 4章 S-05・S-06、docs/05 A-23・A-41）
// URL は /listings/:listingId/purchase。S-05 と S-06 は同じページで、購入に成功したら S-06 の表示に切り替える
//
// 開いたとき:
//   未ログイン → ログイン（S-08）へ。元のパスを state.from に入れて、ログイン後にここへ戻す（docs/03 2.3）
//   ログイン中 → A-23 で出品を読み、商品の要約（写真・モデル・サイズ・状態・価格）を出す
//     削除済み・売り切れ・自分の出品なら、購入ボタンを出さずに理由を出す
// 「購入を確定する」→ A-41
//   成功 → S-06（「取引画面へ」は /orders/:orderId、「ホームへ」は /）
//   失敗 → エラーコードごとに分かる言葉で出す（売り切れ 409・自分の出品 400・削除済み 404）
import { ReactNode, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import { getListing, ListingDetailResponse } from "../api/search";
import { purchaseListing } from "../api/orders";

// 購入の失敗。final が true なら、もう一度押しても買えない（売り切れなど）ので購入ボタンを消す
type PurchaseError = { message: string; final: boolean };

function PurchasePage() {
  const navigate = useNavigate();
  const { listingId } = useParams(); // /listings/500/purchase なら "500"
  const id = Number(listingId);

  // A-23 の返事。まだ返事が来ていない間は null
  const [listing, setListing] = useState<ListingDetailResponse | null>(null);
  // 読み込みに失敗したときの説明
  const [loadError, setLoadError] = useState<string | null>(null);
  // 購入の送信中なら true（ボタンの2度押しを防ぐ）
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<PurchaseError | null>(null);
  // 購入に成功したら、A-41 が返した取引の ID が入る（入ったら S-06 を出す）
  const [orderId, setOrderId] = useState<number | null>(null);

  // 開いたとき: ログインを確かめ、出品を読む
  useEffect(() => {
    setListing(null);
    setLoadError(null);
    setPurchaseError(null);
    setOrderId(null);
    // /listings/abc/purchase のように数字でないときは、API を呼ばずに「見つからない」にする
    if (!Number.isInteger(id) || id <= 0) {
      setLoadError("この出品は見つかりませんでした");
      return;
    }
    let active = true; // 読み込み中に画面を離れたら、何もしない
    (async () => {
      if (!auth) {
        setLoadError("ログインの準備ができていません（Firebase の設定がありません）");
        return;
      }
      // ページを開いた直後は、前回のログインを Firebase が思い出している途中なので、終わるまで待つ
      await auth.authStateReady();
      if (!active) return;
      if (!auth.currentUser) {
        navigate("/login", { replace: true, state: { from: `/listings/${id}/purchase` } });
        return;
      }
      try {
        const data = await getListing(id);
        if (active) setListing(data);
      } catch (e) {
        if (!active) return;
        if (e instanceof ApiError && e.code === "NOT_FOUND") {
          setLoadError("この出品は見つかりませんでした");
        } else if (e instanceof ApiError) {
          setLoadError(`出品を読み込めませんでした（${e.message}）`);
        } else {
          setLoadError("出品を読み込めませんでした（予期しないエラー）");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [id, navigate]);

  // 「購入を確定する」を押したとき
  async function handlePurchase() {
    if (purchasing) return;
    setPurchasing(true);
    setPurchaseError(null);
    try {
      const res = await purchaseListing(id);
      setOrderId(res.order_id);
    } catch (e) {
      setPurchaseError(toPurchaseError(e));
    } finally {
      setPurchasing(false);
    }
  }

  // ---- S-06 購入完了 ----
  if (orderId !== null) {
    return (
      <div style={pageStyle}>
        <h1>購入が完了しました</h1>
        <p>出品者の発送をお待ちください。取引の進み具合は取引画面で確かめられます。</p>
        <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
          <Link to={`/orders/${orderId}`} style={buttonStyle}>
            取引画面へ
          </Link>
          <Link to="/" style={{ ...buttonStyle, background: "#555" }}>
            ホームへ
          </Link>
        </div>
      </div>
    );
  }

  // ---- S-05 購入確認 ----
  if (loadError !== null) {
    return (
      <div style={pageStyle}>
        <p>{loadError}</p>
        <Link to="/">ホームへ戻る</Link>
      </div>
    );
  }
  if (listing === null) {
    return (
      <div style={pageStyle}>
        <p>読み込み中…</p>
      </div>
    );
  }

  // 表記サイズと cm。「その他」の出品は size_cm が null なので、表記サイズだけ出す
  const sizeText = listing.size_cm === null ? listing.size_label : `${listing.size_label}（${listing.size_cm.toFixed(1)}cm）`;
  // 要約に出す写真は1枚。サイズタグでない写真を優先する
  const image = listing.images.find((img) => img.kind === "normal") ?? listing.images[0] ?? null;
  // 開いた時点で買えない理由（買えるなら null）
  let closedReason: string | null = null;
  if (listing.status === "deleted") closedReason = "この出品は削除されたため、購入できません";
  else if (listing.status === "sold") closedReason = "この商品はすでに売り切れです";
  else if (listing.is_mine) closedReason = "自分の出品は購入できません";

  return (
    <div style={pageStyle}>
      <h1>購入確認</h1>

      {/* 商品の要約（写真・モデル・サイズ・状態・価格） */}
      <section style={{ display: "flex", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
        {image !== null ? (
          <img src={image.url} alt="商品の写真" style={{ width: 160, height: 160, objectFit: "cover", borderRadius: "8px" }} />
        ) : (
          <div style={noImageStyle}>写真なし</div>
        )}
        <div>
          <p style={{ margin: 0, color: "#666" }}>{listing.brand_name}</p>
          <p style={{ margin: "4px 0", fontSize: "1.2em", fontWeight: "bold" }}>{listing.model_name}</p>
          <table style={{ borderCollapse: "collapse", margin: "8px 0" }}>
            <tbody>
              <Row label="サイズ">{sizeText}</Row>
              <Row label="状態">{listing.condition_rank}</Row>
              <Row label="価格">¥{listing.price.toLocaleString()}</Row>
            </tbody>
          </table>
        </div>
      </section>

      {/* 購入ボタン、または買えない理由 */}
      <div style={{ margin: "24px 0" }}>
        {closedReason !== null ? (
          <p style={closedStyle}>{closedReason}</p>
        ) : purchaseError?.final ? (
          <p role="alert" style={closedStyle}>
            {purchaseError.message}
          </p>
        ) : (
          <>
            {purchaseError !== null && (
              <p role="alert" style={{ color: "#c62828" }}>
                {purchaseError.message}
              </p>
            )}
            <button type="button" onClick={handlePurchase} disabled={purchasing} style={{ ...buttonStyle, border: "none", cursor: purchasing ? "wait" : "pointer" }}>
              {purchasing ? "購入しています…" : "購入を確定する"}
            </button>
          </>
        )}
      </div>

      <Link to={`/listings/${listing.listing_id}`}>出品詳細へ戻る</Link>
    </div>
  );
}

// A-41 の失敗を、画面に出す言葉に変える（docs/05 A-41・1.7）
function toPurchaseError(e: unknown): PurchaseError {
  if (!(e instanceof ApiError)) {
    return { message: "購入できませんでした（予期しないエラー）", final: false };
  }
  switch (e.code) {
    case "LISTING_SOLD_OUT": // 409（開いた後に、ほかの人が先に買った場合も）
      return { message: "申し訳ありません。この商品はすでに売り切れました", final: true };
    case "CANNOT_BUY_OWN_LISTING": // 400
      return { message: "自分の出品は購入できません", final: true };
    case "NOT_FOUND": // 404（存在しない・削除済み）
      return { message: "この出品は削除されたため、購入できません", final: true };
    case "UNAUTHORIZED":
      return { message: "ログインの期限が切れました。ログインし直してください", final: false };
    case "NETWORK_ERROR":
      return { message: "通信できませんでした。通信を確かめて、もう一度お試しください", final: false };
    default:
      return { message: `購入できませんでした（${e.message}）`, final: false };
  }
}

// 要約の表の1行
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th style={{ ...cellStyle, background: "#f5f5f5", textAlign: "left", whiteSpace: "nowrap" }}>{label}</th>
      <td style={cellStyle}>{children}</td>
    </tr>
  );
}

// 見た目（*.css は front 共通の担当なので、このページだけの見た目はここに書く）
const pageStyle = { maxWidth: "800px", margin: "0 auto", padding: "16px", textAlign: "left" as const };
const cellStyle = { border: "1px solid #ccc", padding: "6px 12px" };
const closedStyle = { display: "inline-block", background: "#eee", color: "#555", padding: "12px 32px", borderRadius: "8px", fontWeight: "bold" as const, margin: 0 };
const buttonStyle = { display: "inline-block", padding: "12px 32px", background: "#e53935", color: "#fff", borderRadius: "8px", textDecoration: "none", fontWeight: "bold" as const, fontSize: "1em" };
const noImageStyle = { width: 160, height: 160, borderRadius: "8px", background: "#eee", color: "#888", display: "flex", alignItems: "center", justifyContent: "center" };

export default PurchasePage;

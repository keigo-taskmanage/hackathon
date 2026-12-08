// S-04 出品詳細（docs/03 4章 S-04、docs/05 A-23）
// 1つの出品について、写真（サイズタグを含む）・靴の情報・価格などを出し、購入（S-05）へ進めるようにする
//
// 購入ボタンのところの出し分け（docs/03 S-04）:
//   status が deleted              →「この出品は削除されました」（ボタンなし）
//   status が sold                 →「売り切れ」（ボタンなし）
//   on_sale で自分の出品（is_mine） →「編集する」（S-15 /listings/:id/edit）
//   on_sale でそれ以外              →「購入する」（S-05 /listings/:id/purchase。未ログインなら S-05 がログインへ送る）
import { ReactNode, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { getListing, ListingDetailResponse, ListingImage } from "../api/search";

function ListingDetailPage() {
  const { listingId } = useParams(); // /listings/500 なら "500"
  // A-23 の返事。まだ返事が来ていない間は null
  const [listing, setListing] = useState<ListingDetailResponse | null>(null);
  // 失敗したときの説明。失敗していなければ null
  const [error, setError] = useState<string | null>(null);
  // 拡大して見ている写真。見ていなければ null
  const [zoomed, setZoomed] = useState<ListingImage | null>(null);

  // listingId が変わるたびに A-23 を呼ぶ
  useEffect(() => {
    setListing(null);
    setError(null);
    setZoomed(null);

    const id = Number(listingId);
    // /listings/abc のように数字でないときは、API を呼ばずに「見つからない」にする
    if (!Number.isInteger(id) || id <= 0) {
      setError("この出品は見つかりませんでした");
      return;
    }

    // 返事が来る前に別の出品へ移ったら、古い返事は使わない
    let ignore = false;
    async function loadListing() {
      try {
        const data = await getListing(id);
        if (!ignore) setListing(data);
      } catch (e) {
        if (ignore) return;
        if (e instanceof ApiError && e.code === "NOT_FOUND") {
          setError("この出品は見つかりませんでした");
        } else if (e instanceof ApiError) {
          setError(`出品を読み込めませんでした（${e.message}）`);
        } else {
          setError("出品を読み込めませんでした（予期しないエラー）");
        }
      }
    }
    loadListing();
    return () => {
      ignore = true;
    };
  }, [listingId]);

  if (error !== null) {
    return (
      <div style={pageStyle}>
        <p>{error}</p>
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
  const footRange =
    listing.foot_length_min !== null && listing.foot_length_max !== null
      ? `足長 ${listing.foot_length_min.toFixed(1)}〜${listing.foot_length_max.toFixed(1)}cm の人に合うサイズ`
      : null;

  return (
    <div style={pageStyle}>
      {/* 写真（普通の写真とサイズタグの写真）。押すと拡大する */}
      <section>
        {listing.images.length === 0 ? (
          <p>写真はありません</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {listing.images.map((image, i) => (
              <li key={`${image.url}-${i}`}>
                <button type="button" onClick={() => setZoomed(image)} style={thumbButtonStyle} aria-label={`${imageLabel(image, i)}を拡大`}>
                  <img src={image.url} alt={imageLabel(image, i)} style={{ width: 120, height: 120, objectFit: "cover", borderRadius: "8px", display: "block" }} />
                  {image.kind === "size_tag" && <span style={tagStyle}>サイズタグ</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 靴の情報 */}
      <section>
        <p style={{ margin: 0, color: "#666" }}>{listing.brand_name}</p>
        <h1 style={{ margin: "4px 0" }}>
          {/* モデルがある出品なら、モデル詳細（S-03）へ戻れるようにする */}
          {listing.model_id !== null ? <Link to={`/models/${listing.model_id}`}>{listing.model_name}</Link> : listing.model_name}
        </h1>
        <p style={{ margin: "8px 0", fontSize: "1.6em", fontWeight: "bold" }}>¥{listing.price.toLocaleString()}</p>

        <FitMessage isMyFit={listing.is_my_fit} />

        {/* 購入ボタン（上の「出し分け」のとおり） */}
        <div style={{ margin: "16px 0" }}>
          <ActionArea listing={listing} />
        </div>

        <table style={{ borderCollapse: "collapse", margin: "12px 0" }}>
          <tbody>
            <Row label="サイズ">
              {sizeText}
              {footRange && <div style={{ color: "#666", fontSize: "0.9em" }}>{footRange}</div>}
            </Row>
            <Row label="状態">{listing.condition_rank}</Row>
            <Row label="用途">{listing.purpose_names.length > 0 ? listing.purpose_names.join("・") : "なし"}</Row>
            <Row label="買った年">{listing.purchase_year}年</Row>
            <Row label="出品者">{listing.seller_nickname}</Row>
          </tbody>
        </table>

        <h2>説明</h2>
        <p style={{ whiteSpace: "pre-wrap" }}>{listing.description ?? "説明はありません"}</p>
      </section>

      {/* 拡大した写真。背景か「閉じる」を押すと閉じる */}
      {zoomed !== null && (
        <div role="dialog" aria-label="写真の拡大" onClick={() => setZoomed(null)} style={overlayStyle}>
          <img src={zoomed.url} alt="拡大した写真" style={{ maxWidth: "90vw", maxHeight: "80vh", borderRadius: "8px" }} />
          <button type="button" onClick={() => setZoomed(null)} style={{ marginTop: "12px" }}>
            閉じる
          </button>
        </div>
      )}
    </div>
  );
}

// 写真の説明（画面の読み上げ用・テスト用）
function imageLabel(image: ListingImage, index: number) {
  return image.kind === "size_tag" ? `サイズタグの写真 ${index + 1}` : `写真 ${index + 1}`;
}

// 自分の足に合うか（docs/03 S-04）。null（ゲスト・足の情報なし・「その他」の出品）なら何も出さない
function FitMessage({ isMyFit }: { isMyFit: boolean | null }) {
  if (isMyFit === null) return null;
  return isMyFit ? (
    <p style={{ ...fitStyle, background: "#e8f5e9", borderColor: "#4caf50" }}>あなたの足に合うサイズです</p>
  ) : (
    <p style={{ ...fitStyle, background: "#fff3e0", borderColor: "#ff9800" }}>あなたの足には合わない可能性があります</p>
  );
}

// 購入・編集のボタン、または売り切れ・削除の表示
function ActionArea({ listing }: { listing: ListingDetailResponse }) {
  if (listing.status === "deleted") return <p style={closedStyle}>この出品は削除されました</p>;
  if (listing.status === "sold") return <p style={closedStyle}>売り切れ</p>;
  // 自分の出品は買えない（A-41 で 400）ので、代わりに編集へ
  if (listing.is_mine) {
    return (
      <Link to={`/listings/${listing.listing_id}/edit`} style={{ ...buttonStyle, background: "#555" }}>
        編集する
      </Link>
    );
  }
  return (
    <Link to={`/listings/${listing.listing_id}/purchase`} style={buttonStyle}>
      購入する
    </Link>
  );
}

// 情報の表の1行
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
const fitStyle = { border: "1px solid", borderRadius: "8px", padding: "8px 12px", margin: "8px 0" };
const closedStyle = { display: "inline-block", background: "#eee", color: "#555", padding: "12px 32px", borderRadius: "8px", fontWeight: "bold" as const, margin: 0 };
const thumbButtonStyle = { position: "relative" as const, padding: 0, border: "1px solid #ddd", borderRadius: "8px", background: "none", cursor: "zoom-in" };
const tagStyle = { position: "absolute" as const, left: 4, bottom: 4, padding: "2px 6px", background: "#333", color: "#fff", borderRadius: "4px", fontSize: "0.75em" };
const buttonStyle = { display: "inline-block", padding: "12px 32px", background: "#e53935", color: "#fff", borderRadius: "8px", textDecoration: "none", fontWeight: "bold" as const };
const overlayStyle = {
  position: "fixed" as const,
  inset: 0,
  background: "rgba(0, 0, 0, 0.8)",
  display: "flex",
  flexDirection: "column" as const,
  alignItems: "center",
  justifyContent: "center",
  zIndex: 1000,
};

export default ListingDetailPage;

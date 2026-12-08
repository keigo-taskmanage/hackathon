// S-03 モデル詳細（docs/03 4章 S-03、docs/05 A-22）
// 1つの靴のモデルについて、モデルの情報・あなたに合うサイズ・サイズ表・出品の一覧を出す
//
// 出品の分け方（docs/05 A-22）:
//   A-22 は全部のサイズの出品中の出品を安い順で返す。
//   size_label が my_fit_size と同じものを「あなたに合うサイズの出品」、それ以外を「他のサイズの出品」にする
//   my_fit_size が null（ゲスト・足の情報が未登録）のときは、分けずに全部出して、登録を案内する
import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { getModel, ModelDetailResponse, ModelListingItem } from "../api/search";

function ModelDetailPage() {
  const { modelId } = useParams(); // /models/3 なら "3"
  const location = useLocation();
  // A-22 の返事。まだ返事が来ていない間は null
  const [model, setModel] = useState<ModelDetailResponse | null>(null);
  // 失敗したときの説明。失敗していなければ null
  const [error, setError] = useState<string | null>(null);
  // 「他のサイズも見る」を押したかどうか
  const [showOtherSizes, setShowOtherSizes] = useState(false);

  // modelId が変わるたびに A-22 を呼ぶ
  useEffect(() => {
    // 前のモデルの表示を消してから読み込む
    setModel(null);
    setError(null);
    setShowOtherSizes(false);

    const id = Number(modelId);
    // /models/abc のように数字でないときは、API を呼ばずに「見つからない」にする
    if (!Number.isInteger(id) || id <= 0) {
      setError("このモデルは見つかりませんでした");
      return;
    }

    // 返事が来る前に別のモデルへ移ったら、古い返事は使わない
    let ignore = false;
    async function loadModel() {
      try {
        const data = await getModel(id);
        if (!ignore) setModel(data);
      } catch (e) {
        if (ignore) return;
        if (e instanceof ApiError && e.code === "NOT_FOUND") {
          setError("このモデルは見つかりませんでした");
        } else if (e instanceof ApiError) {
          setError(`モデルを読み込めませんでした（${e.message}）`);
        } else {
          setError("モデルを読み込めませんでした（予期しないエラー）");
        }
      }
    }
    loadModel();
    return () => {
      ignore = true;
    };
  }, [modelId]);

  if (error !== null) {
    return (
      <div style={pageStyle}>
        <p>{error}</p>
        <Link to="/">ホームへ戻る</Link>
      </div>
    );
  }
  if (model === null) {
    return (
      <div style={pageStyle}>
        <p>読み込み中…</p>
      </div>
    );
  }

  // 出品を「合うサイズ」と「他のサイズ」に分ける（A-22 が安い順で返すので、分けても安い順のまま）
  const fitSize = model.my_fit_size;
  const fitListings = fitSize === null ? [] : model.listings.filter((l) => l.size_label === fitSize);
  const otherListings = fitSize === null ? [] : model.listings.filter((l) => l.size_label !== fitSize);
  // 合うサイズの、サイズ表の行（足長の範囲を出すため）
  const fitRow = model.size_chart.find((row) => row.size_label === fitSize);

  let listingSection: ReactNode;
  if (fitSize === null) {
    // ゲスト・足の情報が未登録: 全部の出品を出し、登録を案内する（S-02 の案内と同じ考え方）
    listingSection = (
      <section>
        <p style={noticeStyle}>
          <Link to="/login" state={{ from: location.pathname }}>
            ログイン
          </Link>
          して足の情報を登録すると、あなたに合うサイズが分かります
        </p>
        <h2>出品（全部のサイズ）</h2>
        <ListingList listings={model.listings} emptyText="出品中の商品はまだありません" />
      </section>
    );
  } else {
    listingSection = (
      <section>
        <h2>あなたに合うサイズ（{fitSize}cm）の出品</h2>
        <ListingList listings={fitListings} emptyText="あなたに合うサイズの出品はまだありません" />

        {otherListings.length > 0 && (
          <>
            <button type="button" onClick={() => setShowOtherSizes(!showOtherSizes)}>
              {showOtherSizes ? "他のサイズを閉じる" : `他のサイズも見る（${otherListings.length}件）`}
            </button>
            {showOtherSizes && (
              <>
                <h2>他のサイズの出品</h2>
                <ListingList listings={otherListings} emptyText="" />
              </>
            )}
          </>
        )}
      </section>
    );
  }

  return (
    <div style={pageStyle}>
      {/* モデルの情報 */}
      <section style={{ display: "flex", gap: "24px", flexWrap: "wrap", alignItems: "flex-start" }}>
        <ShoeImage src={model.image_url} alt={model.model_name} size={240} />
        <div>
          <p style={{ margin: 0, color: "#666" }}>{model.brand_name}</p>
          <h1 style={{ margin: "4px 0" }}>{model.model_name}</h1>
          <p style={{ margin: 0, color: "#666" }}>型番: {model.model_code}</p>
          <p>
            用途: {model.purpose_names.length > 0 ? model.purpose_names.join("・") : "なし"}
            {model.is_wide && <span style={tagStyle}>ワイド</span>}
          </p>
        </div>
      </section>

      {/* あなたに合うサイズ */}
      {fitSize !== null && (
        <section style={fitBoxStyle}>
          <p style={{ margin: 0 }}>あなたに合うサイズ</p>
          <p style={{ margin: "4px 0", fontSize: "1.8em", fontWeight: "bold" }}>{fitSize}cm</p>
          {fitRow && (
            <p style={{ margin: 0, color: "#666" }}>
              足長 {fitRow.foot_length_min.toFixed(1)}〜{fitRow.foot_length_max.toFixed(1)}cm の人に合うサイズです
            </p>
          )}
        </section>
      )}

      {listingSection}

      {/* サイズ表 */}
      <section>
        <h2>サイズ表</h2>
        {model.size_chart.length === 0 ? (
          <p>サイズ表はまだありません</p>
        ) : (
          <table style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={cellStyle}>表記サイズ</th>
                <th style={cellStyle}>合う足長</th>
              </tr>
            </thead>
            <tbody>
              {model.size_chart.map((row) => (
                <tr
                  key={row.size_label}
                  // 自分に合うサイズの行を目立たせる
                  style={row.size_label === fitSize ? { background: "#fff3c4", fontWeight: "bold" } : undefined}
                >
                  <td style={cellStyle}>{row.size_label}cm</td>
                  <td style={cellStyle}>
                    {row.foot_length_min.toFixed(1)}〜{row.foot_length_max.toFixed(1)}cm
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

// 出品の一覧。1件押すと出品詳細（S-04）へ
function ListingList({ listings, emptyText }: { listings: ModelListingItem[]; emptyText: string }) {
  if (listings.length === 0) {
    return <p>{emptyText}</p>;
  }
  return (
    <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
      {listings.map((listing) => (
        <li key={listing.listing_id}>
          <Link
            to={`/listings/${listing.listing_id}`}
            style={{ display: "flex", gap: "12px", alignItems: "center", color: "inherit", textDecoration: "none", border: "1px solid #ddd", borderRadius: "8px", padding: "8px" }}
          >
            <ShoeImage src={listing.thumbnail_url} alt={`出品 ${listing.listing_id}`} size={64} />
            <span>{listing.size_label}cm</span>
            <span>状態 {listing.condition_rank}</span>
            <span style={{ marginLeft: "auto", fontWeight: "bold" }}>¥{listing.price.toLocaleString()}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// 靴の画像。URL がない（null）か、読み込めなかったときは、仮の画像（「画像なし」の灰色の箱）を出す
// （モデルの公式画像は最初の1周では集めていないので null が来る。docs/04 shoe_models.image_url）
function ShoeImage({ src, alt, size }: { src: string | null; alt: string; size: number }) {
  const [failed, setFailed] = useState(false);
  const boxStyle = { width: size, height: size, borderRadius: "8px", flexShrink: 0 };

  if (src === null || failed) {
    return (
      <div
        role="img"
        aria-label={`${alt}（画像なし）`}
        style={{ ...boxStyle, background: "#e0e0e0", color: "#888", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size > 100 ? "1em" : "0.7em" }}
      >
        画像なし
      </div>
    );
  }
  return <img src={src} alt={alt} onError={() => setFailed(true)} style={{ ...boxStyle, objectFit: "cover" }} />;
}

// 見た目（*.css は front 共通の担当なので、このページだけの見た目はここに書く）
const pageStyle = { maxWidth: "800px", margin: "0 auto", padding: "16px", textAlign: "left" as const };
const noticeStyle = { background: "#eef6ff", padding: "8px 12px", borderRadius: "8px" };
const fitBoxStyle = { background: "#fff8e1", border: "1px solid #f0c000", borderRadius: "8px", padding: "12px 16px", margin: "16px 0" };
const tagStyle = { marginLeft: "8px", padding: "2px 8px", background: "#333", color: "#fff", borderRadius: "4px", fontSize: "0.8em" };
const cellStyle = { border: "1px solid #ccc", padding: "4px 12px" };

export default ModelDetailPage;

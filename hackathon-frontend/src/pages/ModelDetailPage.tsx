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
import { BackLink, ErrorMessage, Loading, Page } from "../components/ui";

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
      <Page width="wide">
        <ErrorMessage>{error}</ErrorMessage>
        <BackLink to="/">ホームへ戻る</BackLink>
      </Page>
    );
  }
  if (model === null) {
    return (
      <Page width="wide">
        <Loading />
      </Page>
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
    // ゲスト・足の情報が未登録: 全部の出品を出す（登録の案内は、上の「あなたに合うサイズ」の場所に出す）
    listingSection = (
      <section className="model-section">
        <h2 className="h2 mt-0">出品（全部のサイズ）</h2>
        <ListingList listings={model.listings} emptyText="出品中の商品はまだありません" />
      </section>
    );
  } else {
    listingSection = (
      <section className="model-section">
        <h2 className="h2 mt-0">あなたに合うサイズ（{fitSize}cm）の出品</h2>
        <ListingList listings={fitListings} emptyText="あなたに合うサイズの出品はまだありません" />

        {otherListings.length > 0 && (
          <>
            <button
              type="button"
              className="btn btn-secondary model-other-toggle"
              onClick={() => setShowOtherSizes(!showOtherSizes)}
            >
              {showOtherSizes ? "他のサイズを閉じる" : `他のサイズも見る（${otherListings.length}件）`}
            </button>
            {showOtherSizes && (
              <>
                <h2 className="h2">他のサイズの出品</h2>
                <ListingList listings={otherListings} emptyText="" />
              </>
            )}
          </>
        )}
      </section>
    );
  }

  return (
    <Page width="wide">
      {/* モデルの情報（左: 写真 / 右: ブランド・名前・型番・用途・あなたに合うサイズ） */}
      <section className="panel model-summary">
        <ShoeImage src={model.image_url} alt={model.model_name} className="model-photo photo-lg" />
        <div className="model-info">
          <p className="brand-label">{model.brand_name}</p>
          <h1 className="h1 mb-0 model-name">{model.model_name}</h1>
          <p className="note note-muted model-code">型番: {model.model_code}</p>
          <div className="model-purpose">
            <p className="text">
              用途: {model.purpose_names.length > 0 ? model.purpose_names.join("・") : "なし"}
            </p>
            {model.is_wide && <span className="tag tag-strong">ワイド</span>}
          </div>

          {fitSize !== null ? (
            // あなたに合うサイズ
            <section className="notice notice-good model-fit">
              <p className="model-fit-title">あなたに合うサイズ</p>
              <p className="big-number model-fit-size">{fitSize}cm</p>
              {fitRow && (
                <p className="notice-sub model-fit-note num">
                  足長 {fitRow.foot_length_min.toFixed(1)}〜{fitRow.foot_length_max.toFixed(1)}cm の人に合うサイズです
                </p>
              )}
            </section>
          ) : (
            // ゲスト・足の情報が未登録: 登録を案内する（S-02 の案内と同じ考え方）
            <p className="notice notice-warn model-fit">
              <Link to="/login" state={{ from: location.pathname }}>
                ログイン
              </Link>
              して足の情報を登録すると、あなたに合うサイズが分かります
            </p>
          )}
        </div>
      </section>

      {listingSection}

      {/* サイズ表 */}
      <section className="model-section">
        <h2 className="h2 mt-0">サイズ表</h2>
        {model.size_chart.length === 0 ? (
          <p className="text text-secondary">サイズ表はまだありません</p>
        ) : (
          <div className="model-size-panel">
            <table className="table model-size-table">
              <thead>
                <tr>
                  <th>表記サイズ</th>
                  <th>合う足長</th>
                </tr>
              </thead>
              <tbody>
                {model.size_chart.map((row) => (
                  // 自分に合うサイズの行を目立たせる
                  <tr key={row.size_label} className={row.size_label === fitSize ? "is-highlight" : undefined}>
                    <td>{row.size_label}cm</td>
                    <td>
                      {row.foot_length_min.toFixed(1)}〜{row.foot_length_max.toFixed(1)}cm
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Page>
  );
}

// 出品の一覧。1件押すと出品詳細（S-04）へ
function ListingList({ listings, emptyText }: { listings: ModelListingItem[]; emptyText: string }) {
  if (listings.length === 0) {
    return emptyText ? <p className="text text-secondary">{emptyText}</p> : null;
  }
  return (
    <ul className="list">
      {listings.map((listing) => (
        <li key={listing.listing_id}>
          <Link to={`/listings/${listing.listing_id}`} className="list-row">
            <ShoeImage src={listing.thumbnail_url} alt={`出品 ${listing.listing_id}`} className="model-row-photo photo-cover" />
            <span className="model-row-size num">{listing.size_label}cm</span>
            <span className="tag">状態 {listing.condition_rank}</span>
            <span className="list-row-end">
              <span className="model-row-price num">¥{listing.price.toLocaleString()}</span>
              <span className="model-row-arrow" aria-hidden="true">
                &gt;
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// 靴の画像。URL がない（null）か、読み込めなかったときは、仮の画像（「画像なし」の灰色の箱）を出す
// （モデルの公式画像は最初の1周では集めていないので null が来る。docs/04 shoe_models.image_url）
// 大きさは className で決める（styles/pages.css）
function ShoeImage({ src, alt, className }: { src: string | null; alt: string; className: string }) {
  const [failed, setFailed] = useState(false);

  if (src === null || failed) {
    return (
      <div role="img" aria-label={`${alt}（画像なし）`} className={`no-photo ${className}`}>
        画像なし
      </div>
    );
  }
  return <img src={src} alt={alt} onError={() => setFailed(true)} className={`photo ${className}`} />;
}

export default ModelDetailPage;

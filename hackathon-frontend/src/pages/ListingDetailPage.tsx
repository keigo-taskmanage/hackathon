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
import { BackLink, ErrorMessage, Loading, NoPhoto, Page } from "../components/ui";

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
      <Page width="wide">
        <ErrorMessage>{error}</ErrorMessage>
        <BackLink to="/">ホームへ戻る</BackLink>
      </Page>
    );
  }
  if (listing === null) {
    return (
      <Page width="wide">
        <Loading />
      </Page>
    );
  }

  // 表記サイズと cm。「その他」の出品は size_cm が null なので、表記サイズだけ出す
  const sizeText = listing.size_cm === null ? listing.size_label : `${listing.size_label}（${listing.size_cm.toFixed(1)}cm）`;
  const footRange =
    listing.foot_length_min !== null && listing.foot_length_max !== null
      ? `足長 ${listing.foot_length_min.toFixed(1)}〜${listing.foot_length_max.toFixed(1)}cm の人に合うサイズ`
      : null;

  return (
    <Page width="wide">
      <div className="listing-layout">
        {/* 左: 写真（普通の写真とサイズタグの写真）。押すと拡大する */}
        <section className="listing-gallery">
          {listing.images.length === 0 ? (
            <NoPhoto label="写真はありません" className="listing-no-photo" />
          ) : (
            <ul className="listing-photos">
              {listing.images.map((image, i) => (
                <li key={`${image.url}-${i}`}>
                  <button
                    type="button"
                    onClick={() => setZoomed(image)}
                    className="listing-photo-button"
                    aria-label={`${imageLabel(image, i)}を拡大`}
                  >
                    <img src={image.url} alt={imageLabel(image, i)} className="photo listing-photo" />
                    {image.kind === "size_tag" && <span className="tag tag-filled listing-photo-tag">サイズタグ</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 右: 靴の情報 */}
        <section className="panel listing-info">
          <p className="brand-label">{listing.brand_name}</p>
          <h1 className="h1 mb-0 listing-name">
            {/* モデルがある出品なら、モデル詳細（S-03）へ戻れるようにする */}
            {listing.model_id !== null ? <Link to={`/models/${listing.model_id}`}>{listing.model_name}</Link> : listing.model_name}
          </h1>
          <p className="big-number listing-price">¥{listing.price.toLocaleString()}</p>

          <FitMessage isMyFit={listing.is_my_fit} />

          {/* 購入ボタン（上の「出し分け」のとおり） */}
          <div className="listing-action">
            <ActionArea listing={listing} />
          </div>

          <table className="table listing-table">
            <tbody>
              <Row label="サイズ">
                {sizeText}
                {footRange && <div className="note">{footRange}</div>}
              </Row>
              <Row label="状態">{listing.condition_rank}</Row>
              <Row label="用途">{listing.purpose_names.length > 0 ? listing.purpose_names.join("・") : "なし"}</Row>
              <Row label="買った年">{listing.purchase_year}年</Row>
              <Row label="出品者">{listing.seller_nickname}</Row>
            </tbody>
          </table>

          <h2 className="h2">説明</h2>
          <p className="text pre-wrap">{listing.description ?? "説明はありません"}</p>
        </section>
      </div>

      {/* 拡大した写真。背景か「閉じる」を押すと閉じる */}
      {zoomed !== null && (
        <div role="dialog" aria-label="写真の拡大" onClick={() => setZoomed(null)} className="modal-overlay">
          <img src={zoomed.url} alt="拡大した写真" className="listing-zoomed" />
          <button type="button" onClick={() => setZoomed(null)} className="btn btn-plain">
            閉じる
          </button>
        </div>
      )}
    </Page>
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
    <p className="notice notice-good listing-fit">あなたの足に合うサイズです</p>
  ) : (
    <p className="notice notice-warn listing-fit">あなたの足には合わない可能性があります</p>
  );
}

// 購入・編集のボタン、または売り切れ・削除の表示
function ActionArea({ listing }: { listing: ListingDetailResponse }) {
  if (listing.status === "deleted") return <p className="notice notice-closed text-center">この出品は削除されました</p>;
  if (listing.status === "sold") return <p className="notice notice-closed text-center">売り切れ</p>;
  // 自分の出品は買えない（A-41 で 400）ので、代わりに編集へ
  if (listing.is_mine) {
    return (
      <Link to={`/listings/${listing.listing_id}/edit`} className="btn btn-secondary btn-lg btn-block">
        編集する
      </Link>
    );
  }
  return (
    <Link to={`/listings/${listing.listing_id}/purchase`} className="btn btn-primary btn-lg btn-block">
      購入する
    </Link>
  );
}

// 情報の表の1行
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th>{label}</th>
      <td>{children}</td>
    </tr>
  );
}

export default ListingDetailPage;

// S-15 出品の編集（docs/03 S-15、docs/05 A-22・A-23・A-35・A-36）
//
// 開いたとき: A-23 で今の出品の中身を読み、S-13 と同じ入力欄（ListingForm）に入れて出す
//   モデルの出品なら A-22 でモデル（サイズ表・用途）も読む
//   「その他」の出品なら A-13 で用途の一覧を読み、A-23 の用途の名前から ID を探す（A-23 は名前しか返さないため）
// 編集・削除できるのは、自分の出品で、出品中（on_sale）のときだけ（docs/05 A-35）
//   売れた（sold）・削除した（deleted）・他人の出品は、入力欄を出さずに理由を出す
// モデルとサイズタグの写真は変えられない（S-12 で選ぶもののため）。今の値をそのまま送る
//
// 「変更を保存する」→ A-35 → 出品詳細（S-04）へ
// 「この出品を削除する」→ 確認 → A-36 → マイページ（S-10）へ
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import { getPurposes } from "../api/masters";
import { getListing, getModel, ListingDetailResponse, ModelDetailResponse } from "../api/search";
import { deleteListing, updateListing } from "../api/listings";
import ListingForm, { ListingFormValues } from "../components/ListingForm";
import { BackLink, Loading, Page } from "../components/ui";

function ListingEditPage() {
  const navigate = useNavigate();
  const { listingId } = useParams();
  const id = Number(listingId);

  const [listing, setListing] = useState<ListingDetailResponse | null>(null);
  const [model, setModel] = useState<ModelDetailResponse | null>(null);
  const [otherPurposeId, setOtherPurposeId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // 開いたとき: ログインを確かめ、出品の中身を読む
  useEffect(() => {
    setListing(null);
    setModel(null);
    setLoadError(null);
    // /listings/abc/edit のように数字でないときは、API を呼ばずに「見つからない」にする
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
        navigate("/login", { replace: true, state: { from: `/listings/${id}/edit` } });
        return;
      }
      try {
        const data = await getListing(id);
        if (!active) return;
        // 編集できない出品なら、モデルなどは読まずに理由だけ出す
        if (data.status !== "on_sale" || !data.is_mine) {
          setListing(data);
          return;
        }
        if (data.model_id !== null) {
          const modelDetail = await getModel(data.model_id);
          if (!active) return;
          setModel(modelDetail);
        } else {
          const purposes = await getPurposes();
          if (!active) return;
          const found = purposes.find((p) => p.name === data.purpose_names[0]);
          setOtherPurposeId(found?.purpose_id ?? null);
        }
        setListing(data);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.code === "NOT_FOUND") {
          setLoadError("この出品は見つかりませんでした");
        } else {
          setLoadError(`出品を読み込めませんでした（${err instanceof ApiError ? err.message : "予期しないエラー"}）`);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [id, navigate]);

  if (loadError !== null) {
    return (
      <Page width="form">
        <p role="alert" className="error-box">
          {loadError}
        </p>
        <BackLink to="/mypage">マイページへ戻る</BackLink>
      </Page>
    );
  }
  if (listing === null) {
    return (
      <Page width="form">
        <Loading />
      </Page>
    );
  }

  // 編集できない出品（docs/03 S-15: 出品中のときだけ開ける）
  const blockedReason =
    !listing.is_mine
      ? "自分の出品だけ編集できます"
      : listing.status === "sold"
        ? "売れた出品は編集・削除できません"
        : listing.status === "deleted"
          ? "この出品は削除されました"
          : null;
  if (blockedReason !== null) {
    return (
      <Page width="form">
        <p role="alert" className="notice notice-closed">
          {blockedReason}
        </p>
        <div className="edit-blocked-links">
          {listing.status !== "deleted" && (
            <Link to={`/listings/${listing.listing_id}`} className="link">
              出品詳細を見る
            </Link>
          )}
          <BackLink to="/mypage">マイページへ戻る</BackLink>
        </div>
      </Page>
    );
  }

  const isOther = listing.model_id === null;
  const sizeTagImageUrl = listing.images.find((img) => img.kind === "size_tag")?.url ?? "";
  const imageUrls = listing.images.filter((img) => img.kind === "normal").map((img) => img.url);

  // 「変更を保存する」: 入力の確かめは ListingForm が済ませている。失敗したら投げれば、ListingForm がメッセージを出す
  const handleSubmit = async (values: ListingFormValues) => {
    // predicted_price は A-35 では送らない（出品時に出した予測価格を残すため。docs/05 A-35）
    const { predicted_price, ...rest } = values;
    await updateListing(listing.listing_id, {
      ...rest,
      // モデルとサイズタグの写真は変えない。今の値を送る（A-35 は全項目を送る）
      model_id: listing.model_id,
      other_brand_name: isOther ? listing.brand_name : null,
      other_model_name: isOther ? listing.model_name : null,
      size_tag_image_url: sizeTagImageUrl,
    });
    // replace:「戻る」で編集画面に戻らないようにする
    navigate(`/listings/${listing.listing_id}`, { replace: true });
  };

  // 「この出品を削除する」: 取り消せないので、確認してから A-36 を呼ぶ
  const handleDelete = async () => {
    if (!window.confirm("この出品を削除します。元に戻せません。よろしいですか？")) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteListing(listing.listing_id);
      navigate("/mypage", { replace: true });
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "予期しないエラー");
      setDeleting(false);
    }
  };

  return (
    <Page width="form">
      <div className="panel form-panel">
        <h1 className="h1 mb-0">出品の編集</h1>
        <ListingForm
          model={model}
          other={isOther ? { brand_name: listing.brand_name, model_name: listing.model_name } : null}
          sizeTagImageUrl={sizeTagImageUrl}
          initial={{
            size_label: listing.size_label,
            condition_rank: listing.condition_rank,
            image_urls: imageUrls,
            purchase_year: listing.purchase_year,
            other_purpose_id: otherPurposeId,
            price: listing.price,
            description: listing.description,
          }}
          submitLabel="変更を保存する"
          submittingLabel="保存中…"
          onSubmit={handleSubmit}
        />

        {/* 削除（S-15 だけ）。区切り線の下に置く */}
        <div className="edit-danger-zone">
          {deleteError !== null && (
            <p role="alert" className="error-box">
              {deleteError}
            </p>
          )}
          <button type="button" onClick={handleDelete} disabled={deleting} className="btn btn-danger btn-block edit-delete">
            {deleting ? "削除中…" : "この出品を削除する"}
          </button>
        </div>
      </div>
    </Page>
  );
}

export default ListingEditPage;

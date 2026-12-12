// S-13 出品：詳細の入力（docs/03 S-13、docs/02 5章、docs/05 A-22・A-34）
//
// S-12（/sell）でモデルとサイズタグの写真を決めてから、ここへ来る。受け取るもの（state）:
//   model_id（「その他」なら null）・other_brand_name・other_model_name・size_tag_image_url
//   size_label・color（S-12 でタグから読み取れたときだけ。最初から入れておく。なければ null）
// state がない（再読み込み・URL を直接開いた）ときは /sell へ戻す
//
// 入力欄と入力の確かめは、S-15（出品の編集）と同じ部品 ListingForm を使う
// 履き口の写真で状態を判定する（A-38）のは S-13 だけなので、conditionPhoto を付ける
// この画面がするのは、モデルの読み込み（A-22）と「出品する」（A-34）、できたら /sell/done/:listingId へ進むこと
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import { getModel, ModelDetailResponse } from "../api/search";
import { createListing } from "../api/listings";
import ListingForm, { ListingFormValues } from "../components/ListingForm";
import { Loading, Page } from "../components/ui";

// S-12 から受け取るもの（docs/03 S-12）
type SellState = {
  model_id: number | null;
  other_brand_name: string | null;
  other_model_name: string | null;
  size_tag_image_url: string;
  size_label: string | null;
  color: string | null;
};

// 読み取った文字（size_label・color）。空や文字でないものは null
function readText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

// location.state が S-12 から渡された形になっているかを確かめる。違えば null
function readSellState(state: unknown): SellState | null {
  if (!state || typeof state !== "object") return null;
  const s = state as Record<string, unknown>;
  if (typeof s.size_tag_image_url !== "string" || s.size_tag_image_url === "") return null;
  const read = { size_label: readText(s.size_label), color: readText(s.color) };
  if (typeof s.model_id === "number") {
    return {
      model_id: s.model_id,
      other_brand_name: null,
      other_model_name: null,
      size_tag_image_url: s.size_tag_image_url,
      ...read,
    };
  }
  // 「その他」: ブランド名とモデル名がどちらも入っていること
  if (
    s.model_id === null &&
    typeof s.other_brand_name === "string" && s.other_brand_name.trim() !== "" &&
    typeof s.other_model_name === "string" && s.other_model_name.trim() !== ""
  ) {
    return {
      model_id: null,
      other_brand_name: s.other_brand_name.trim(),
      other_model_name: s.other_model_name.trim(),
      size_tag_image_url: s.size_tag_image_url,
      ...read,
    };
  }
  return null;
}

function SellDetailsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const sell = readSellState(location.state);

  const [model, setModel] = useState<ModelDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // 開いたとき: state とログインを確かめ、モデルの情報（A-22）を読み込む
  useEffect(() => {
    if (sell === null) {
      // S-12 を通っていない。モデル選びからやり直してもらう（docs/03 S-12）
      navigate("/sell", { replace: true });
      return;
    }
    let active = true; // 読み込み中に画面を離れたら、何もしない
    (async () => {
      if (!auth) {
        setLoadError("ログインの準備ができていません（Firebase の設定がありません）");
        setLoading(false);
        return;
      }
      // ページを開いた直後は、前回のログインを Firebase が思い出している途中なので、終わるまで待つ
      await auth.authStateReady();
      if (!active) return;
      if (!auth.currentUser) {
        // 未ログイン。ここの入力は state がないと始められないので、ログイン後は S-12 から（docs/03 2.3）
        navigate("/login", { replace: true, state: { from: "/sell" } });
        return;
      }
      if (sell.model_id !== null) {
        try {
          const detail = await getModel(sell.model_id);
          if (!active) return;
          setModel(detail);
        } catch (err) {
          if (!active) return;
          setLoadError(err instanceof ApiError ? err.message : "予期しないエラー");
        }
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // 開いたときに1回だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // S-12 で読み取ったサイズ。モデルがあるときは、サイズ表にあるときだけ入れる（選択欄にない値は入れられないため）
  const readSizeLabel =
    sell === null || sell.size_label === null
      ? undefined
      : model === null
        ? sell.size_label
        : model.size_chart.some((row) => row.size_label === sell.size_label)
          ? sell.size_label
          : undefined;

  // 「出品する」: 入力の確かめは ListingForm が済ませている。失敗したら投げれば、ListingForm がメッセージを出す
  const handleSubmit = async (values: ListingFormValues) => {
    if (sell === null) return;
    const res = await createListing({
      ...values,
      model_id: sell.model_id,
      other_brand_name: sell.other_brand_name,
      other_model_name: sell.other_model_name,
      size_tag_image_url: sell.size_tag_image_url,
    });
    // replace:「戻る」でこの画面に戻って、同じ出品をもう一度出さないようにする
    navigate(`/sell/done/${res.listing_id}`, { replace: true });
  };

  if (sell === null) {
    return null; // すぐ /sell へ移る
  }
  if (loading) {
    return (
      <Page width="form">
        <Loading />
      </Page>
    );
  }
  if (loadError !== null) {
    return (
      <Page width="form">
        <p role="alert" className="error-box">
          {loadError}
        </p>
      </Page>
    );
  }

  return (
    <Page width="form">
      <div className="panel form-panel">
        <h1 className="h1 mb-0">出品：詳細の入力</h1>
        <ListingForm
          model={model}
          other={
            sell.model_id === null
              ? { brand_name: sell.other_brand_name ?? "", model_name: sell.other_model_name ?? "" }
              : null
          }
          sizeTagImageUrl={sell.size_tag_image_url}
          initial={{ size_label: readSizeLabel, color: sell.color }}
          conditionPhoto
          submitLabel="出品する"
          submittingLabel="出品中…"
          onSubmit={handleSubmit}
        />
      </div>
    </Page>
  );
}

export default SellDetailsPage;

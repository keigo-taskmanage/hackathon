// S-12 出品：モデルを選ぶ（docs/03 S-12、docs/05 A-11・A-12・A-31）
//
// やること（どちらも必須）:
//   1. サイズタグの写真を選ぶ → すぐに A-31（uploadImage）で送り、返ってきた URL を覚える
//   2. モデルを決める
//      - ブランドを選ぶ（A-11）→ そのブランドのモデルを選ぶ（A-12）
//      - 一覧にないときは「その他」→ ブランド名・モデル名を手で入れる
// 「次へ」で S-13（/sell/details）へ、選んだものを state で渡す（docs/03 S-12 の形）
//
// 写真からの読み取り（F-20・A-32）は最初の1周では作らない
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import { BrandModelResponse, BrandResponse, getBrandModels, getBrands } from "../api/masters";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, uploadImage } from "../api/listings";
import { Loading, Page } from "../components/ui";

const PAGE_PATH = "/sell";

// select の中で「一覧にない（その他）」を表す値。ID は数字なので、ぶつからない
const OTHER = "other";

// S-13 へ渡す state の形（docs/03 S-12）。S-13 はこれを location.state から読む
export type SellDetailsState = {
  model_id: number | null; // 「その他」なら null
  other_brand_name: string | null; // 「その他」のときだけ
  other_model_name: string | null; // 「その他」のときだけ
  size_tag_image_url: string; // A-31 が返した URL
};


function SellModelPage() {
  const navigate = useNavigate();

  const [brands, setBrands] = useState<BrandResponse[]>([]);
  const [models, setModels] = useState<BrandModelResponse[]>([]);

  // 選んだもの（select の値は文字列。"" は未選択、OTHER は「その他」）
  const [brandId, setBrandId] = useState("");
  const [modelId, setModelId] = useState("");
  const [otherBrandName, setOtherBrandName] = useState("");
  const [otherModelName, setOtherModelName] = useState("");

  // サイズタグの写真（A-31 が返した URL）
  const [tagImageUrl, setTagImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // API のエラーを画面に出す。会員登録がまだなら、ニックネームの入力へ（docs/05 1.1）
  const handleApiError = (err: unknown) => {
    if (err instanceof ApiError && err.code === "USER_NOT_REGISTERED") {
      navigate("/signup", { replace: true, state: { from: PAGE_PATH } });
      return;
    }
    setError(err instanceof ApiError ? err.message : "予期しないエラー");
  };

  // 開いたとき: ログインを確かめ、ブランドの一覧を読み込む
  useEffect(() => {
    let active = true; // 読み込み中に画面を離れたら、何もしない
    (async () => {
      if (!auth) {
        setError("ログインの準備ができていません（Firebase の設定がありません）");
        setLoading(false);
        return;
      }
      // 前回のログインを Firebase が思い出し終わるまで待つ
      await auth.authStateReady();
      if (!active) return;
      if (!auth.currentUser) {
        // 未ログイン: ログインしたらここへ戻ってもらう（docs/03 2.3）
        navigate("/login", { replace: true, state: { from: PAGE_PATH } });
        return;
      }
      try {
        const list = await getBrands();
        if (!active) return;
        setBrands(list);
      } catch (err) {
        if (!active) return;
        handleApiError(err);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // 開いたときに1回だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ブランドを選び直したら、そのブランドのモデルを読み込む（A-12）
  useEffect(() => {
    setModels([]);
    setModelId("");
    if (brandId === "" || brandId === OTHER) return;
    let active = true;
    setModelsLoading(true);
    getBrandModels(Number(brandId))
      .then((list) => {
        if (active) setModels(list);
      })
      .catch((err) => {
        if (active) handleApiError(err);
      })
      .finally(() => {
        if (active) setModelsLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId]);

  // 写真を選んだら、すぐに A-31 で送る
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // 送れない写真は、送る前に止める（docs/05 A-31: JPEG・PNG、10MB まで）
    if (!IMAGE_TYPES.includes(file.type)) {
      setError("写真は JPEG か PNG にしてください");
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      setError("写真は 10MB までにしてください");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const res = await uploadImage(file);
      setTagImageUrl(res.url);
    } catch (err) {
      handleApiError(err);
    }
    setUploading(false);
  };

  // 「その他」かどうか: ブランドが「その他」、またはモデルが「その他」
  const isOther = brandId === OTHER || modelId === OTHER;
  const selectedBrand = brands.find((b) => String(b.brand_id) === brandId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagImageUrl) {
      setError("サイズタグの写真を選んでください");
      return;
    }
    let state: SellDetailsState;
    if (isOther) {
      // ブランドを一覧から選んだときは、その名前を使う
      const brandName = brandId === OTHER ? otherBrandName.trim() : selectedBrand?.name ?? "";
      const modelName = otherModelName.trim();
      if (brandName === "" || modelName === "") {
        setError("ブランド名とモデル名を入れてください");
        return;
      }
      state = {
        model_id: null,
        other_brand_name: brandName,
        other_model_name: modelName,
        size_tag_image_url: tagImageUrl,
      };
    } else {
      if (modelId === "") {
        setError("モデルを選んでください");
        return;
      }
      state = {
        model_id: Number(modelId),
        other_brand_name: null,
        other_model_name: null,
        size_tag_image_url: tagImageUrl,
      };
    }
    navigate("/sell/details", { state });
  };

  if (loading) {
    return (
      <Page width="form">
        <Loading />
      </Page>
    );
  }

  return (
    <Page width="form">
      <div className="panel form-panel">
        <h1 className="h1 mb-0">出品：モデルを選ぶ</h1>

        <form onSubmit={handleSubmit} className="sell-form">
          {/* 1. サイズタグの写真（必須）。capture でスマホならカメラが開く */}
          <div className="field">
            <label htmlFor="size-tag-file" className="field-label">
              サイズタグの写真<span className="required-mark">（必須）</span>
            </label>
            <p className="note">
              靴の内側にあるサイズの表示を撮ってください。買う人も見られます（JPEG・PNG、10MB まで）
            </p>
            <div className="dropzone">
              <input
                id="size-tag-file"
                type="file"
                accept="image/jpeg,image/png"
                capture="environment"
                onChange={handleFileChange}
                disabled={uploading}
              />
            </div>
            {uploading && <Loading>アップロード中…</Loading>}
            {tagImageUrl && !uploading && (
              <img src={tagImageUrl} alt="サイズタグの写真" className="photo photo-cover sell-tag-photo" />
            )}
          </div>

          {/* 2. ブランド → モデル */}
          <div className="sell-model-fields">
            <label className="field">
              <span className="field-label">ブランド</span>
              <select className="select" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                <option value="">選んでください</option>
                {brands.map((b) => (
                  <option key={b.brand_id} value={b.brand_id}>
                    {b.name}
                  </option>
                ))}
                <option value={OTHER}>一覧にない（その他）</option>
              </select>
            </label>

            {brandId !== "" && brandId !== OTHER && (
              <label className="field">
                <span className="field-label">モデル</span>
                <select
                  className="select"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  disabled={modelsLoading}
                >
                  <option value="">{modelsLoading ? "読み込み中…" : "選んでください"}</option>
                  {models.map((m) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.name}（{m.model_code}）
                    </option>
                  ))}
                  <option value={OTHER}>一覧にない（その他）</option>
                </select>
              </label>
            )}

            {/* 「その他」: 名前を手で入れる（DB の長さ: ブランド 100・モデル 200 文字）。ブランドを一覧から選んでいれば、モデル名だけ */}
            {isOther && (
              <div className="sell-other-box">
                {brandId === OTHER && (
                  <label className="field">
                    <span className="field-label">ブランド名</span>
                    <input
                      type="text"
                      maxLength={100}
                      className="input"
                      value={otherBrandName}
                      onChange={(e) => setOtherBrandName(e.target.value)}
                    />
                  </label>
                )}
                <label className="field">
                  <span className="field-label">モデル名</span>
                  <input
                    type="text"
                    maxLength={200}
                    className="input"
                    value={otherModelName}
                    onChange={(e) => setOtherModelName(e.target.value)}
                  />
                </label>
              </div>
            )}
          </div>

          <div className="form-submit sell-next">
            {error && (
              <p role="alert" className="error-box">
                {error}
              </p>
            )}
            <button type="submit" disabled={uploading} className="btn btn-primary sell-next-button">
              次へ
            </button>
          </div>
        </form>
      </div>
    </Page>
  );
}

export default SellModelPage;

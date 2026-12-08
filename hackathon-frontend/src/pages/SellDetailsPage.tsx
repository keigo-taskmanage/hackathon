// S-13 出品：詳細の入力（docs/03 S-13、docs/02 5章、docs/05 A-13・A-14・A-22・A-31・A-33・A-34）
//
// S-12（/sell）でモデルとサイズタグの写真を決めてから、ここへ来る。受け取るもの（state）:
//   model_id（「その他」なら null）・other_brand_name・other_model_name・size_tag_image_url
// state がない（再読み込み・URL を直接開いた）ときは /sell へ戻す
//
// 入力:
//   表記サイズ … モデルのサイズ表（A-22）から選ぶ。選ぶと cm を出す。「その他」は自由入力で cm は出さない
//   状態 A〜D  … 売り手が選ぶ（A-14）
//   写真       … サイズタグとは別に 3〜9 枚。選んだらすぐ1枚ずつ A-31 でアップロードする
//   購入年度   … 西暦の年
//   用途       … モデルの用途を出すだけ（A-22）。「その他」のときだけ1つ選ぶ（A-13）
//   価格       … サイズと状態がそろったら A-33 で予測価格を出す
//   説明文     … 任意
// 「出品する」で A-34 を呼び、できたら /sell/done/:listingId へ
import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import {
  ConditionRankResponse,
  getConditionRanks,
  getPurposes,
  PurposeResponse,
} from "../api/masters";
import { ConditionRank, getModel, ModelDetailResponse } from "../api/search";
import { createListing, predictPrice, uploadImage } from "../api/listings";

// 写真の枚数（サイズタグ以外。docs/05 A-34）
const IMAGES_MIN = 3;
const IMAGES_MAX = 9;
// A-31 で送れる写真（docs/05 A-31）
const IMAGE_TYPES = ["image/jpeg", "image/png"];
const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
// 「その他」の表記サイズの文字数の上限（docs/05 A-34）
const SIZE_LABEL_MAX = 20;
// 購入年度として受け付けるいちばん古い年（打ち間違いに気づけるようにするための目安）
const PURCHASE_YEAR_MIN = 1980;
// 「その他」の表記サイズを打っている途中で、毎回 A-33 を呼ばないように待つ時間（ミリ秒）
const PREDICT_WAIT_MS = 500;

// S-12 から受け取るもの（docs/03 S-12）
type SellState = {
  model_id: number | null;
  other_brand_name: string | null;
  other_model_name: string | null;
  size_tag_image_url: string;
};

// location.state が S-12 から渡された形になっているかを確かめる。違えば null
function readSellState(state: unknown): SellState | null {
  if (!state || typeof state !== "object") return null;
  const s = state as Record<string, unknown>;
  if (typeof s.size_tag_image_url !== "string" || s.size_tag_image_url === "") return null;
  if (typeof s.model_id === "number") {
    return { model_id: s.model_id, other_brand_name: null, other_model_name: null, size_tag_image_url: s.size_tag_image_url };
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
    };
  }
  return null;
}

// アップロードした（している）写真1枚分
type Photo = {
  key: number; // 画面の中で見分けるための番号
  previewUrl: string; // 手元のファイルを画面に出すための URL
  url: string | null; // A-31 が返した URL。アップロード中・失敗は null
  error: string | null;
};

function SellDetailsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const sell = readSellState(location.state);
  const isOther = sell !== null && sell.model_id === null;

  // 選択肢・モデルの情報
  const [model, setModel] = useState<ModelDetailResponse | null>(null);
  const [ranks, setRanks] = useState<ConditionRankResponse[]>([]);
  const [purposes, setPurposes] = useState<PurposeResponse[]>([]);

  // 入力欄の中身（input の値は文字列で持ち、送るときに数値にする）
  const [sizeLabel, setSizeLabel] = useState("");
  const [conditionRank, setConditionRank] = useState<ConditionRank | "">("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [purchaseYear, setPurchaseYear] = useState("");
  const [purposeId, setPurposeId] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");

  // 予測価格（A-33）
  const [predicted, setPredicted] = useState<number | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const photoKey = useRef(0);
  const currentYear = new Date().getFullYear();

  // 開いたとき: state とログインを確かめ、選択肢とモデルの情報を読み込む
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
      try {
        // 3つは互いに関係ないので、同時に呼ぶ
        const [rankList, purposeList, modelDetail] = await Promise.all([
          getConditionRanks(),
          getPurposes(),
          sell.model_id !== null ? getModel(sell.model_id) : Promise.resolve(null),
        ]);
        if (!active) return;
        setRanks(rankList);
        setPurposes(purposeList);
        setModel(modelDetail);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof ApiError ? err.message : "予期しないエラー");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // 開いたときに1回だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // サイズと状態がそろったら、予測価格（A-33）を取り直す
  useEffect(() => {
    if (sell === null || sizeLabel.trim() === "" || conditionRank === "") {
      setPredicted(null);
      setPredictError(null);
      return;
    }
    let active = true; // 待っている間に入力が変わったら、古い返事は使わない
    // サイズを選ぶ（モデルあり）ときはすぐ、打つ（「その他」）ときは打ち終わるまで少し待つ
    const timer = setTimeout(async () => {
      setPredicting(true);
      setPredictError(null);
      try {
        const res = await predictPrice({
          model_id: sell.model_id,
          size_label: sizeLabel.trim(),
          condition_rank: conditionRank,
        });
        if (!active) return;
        setPredicted(res.predicted_price);
        // 価格がまだ空なら、予測価格を入れておく（売り手はあとで変えられる）
        setPrice((cur) => (cur === "" ? String(res.predicted_price) : cur));
      } catch (err) {
        if (!active) return;
        setPredicted(null);
        setPredictError(err instanceof ApiError ? err.message : "予期しないエラー");
      }
      if (active) setPredicting(false);
    }, isOther ? PREDICT_WAIT_MS : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // sell は開いたときから変わらないので、入れない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizeLabel, conditionRank]);

  // 写真を選んだとき: 1枚ずつ A-31 でアップロードする
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // 同じファイルをもう一度選べるように空にする
    if (files.length === 0) return;

    const room = IMAGES_MAX - photos.length;
    if (files.length > room) {
      setError(`写真は ${IMAGES_MAX} 枚までです（あと ${room} 枚選べます）`);
      return;
    }
    setError(null);

    // 先に画面に並べ、アップロードが終わったものから URL を入れる
    const added: { photo: Photo; file: File }[] = files.map((file) => {
      photoKey.current += 1;
      let photoError: string | null = null;
      if (!IMAGE_TYPES.includes(file.type)) {
        photoError = "JPEG か PNG の写真だけ送れます";
      } else if (file.size > IMAGE_MAX_BYTES) {
        photoError = "1枚 10MB までです";
      }
      return {
        file,
        photo: { key: photoKey.current, previewUrl: URL.createObjectURL(file), url: null, error: photoError },
      };
    });
    setPhotos((cur) => [...cur, ...added.map((a) => a.photo)]);

    for (const { photo, file } of added) {
      if (photo.error !== null) continue; // 送れない写真はアップロードしない
      let url: string | null = null;
      let photoError: string | null = null;
      try {
        url = (await uploadImage(file)).url;
      } catch (err) {
        photoError = err instanceof ApiError ? err.message : "アップロードできませんでした";
      }
      setPhotos((cur) => cur.map((p) => (p.key === photo.key ? { ...p, url, error: photoError } : p)));
    }
  };

  const removePhoto = (key: number) => {
    setPhotos((cur) => {
      const target = cur.find((p) => p.key === key);
      if (target) URL.revokeObjectURL(target.previewUrl); // 画面に出すための URL を片付ける
      return cur.filter((p) => p.key !== key);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // ページの再読み込みを止める
    if (sell === null) return;

    // 入力を確かめる（docs/05 A-34 の必須項目）
    const size = sizeLabel.trim();
    if (size === "") {
      setError("表記サイズを選んでください");
      return;
    }
    if (size.length > SIZE_LABEL_MAX) {
      setError(`表記サイズは ${SIZE_LABEL_MAX} 文字までです`);
      return;
    }
    if (conditionRank === "") {
      setError("状態を選んでください");
      return;
    }
    if (photos.some((p) => p.url === null && p.error === null)) {
      setError("写真をアップロードしています。終わるまで待ってください");
      return;
    }
    if (photos.some((p) => p.error !== null)) {
      setError("アップロードできなかった写真を消してください");
      return;
    }
    const imageUrls = photos.map((p) => p.url as string);
    if (imageUrls.length < IMAGES_MIN || imageUrls.length > IMAGES_MAX) {
      setError(`写真はサイズタグとは別に ${IMAGES_MIN}〜${IMAGES_MAX} 枚入れてください`);
      return;
    }
    const year = Number(purchaseYear);
    if (!Number.isInteger(year) || year < PURCHASE_YEAR_MIN || year > currentYear) {
      setError(`購入年度を西暦で入れてください（${PURCHASE_YEAR_MIN}〜${currentYear}）`);
      return;
    }
    if (isOther && purposeId === "") {
      setError("用途を選んでください");
      return;
    }
    const priceValue = Number(price);
    if (price.trim() === "" || !Number.isInteger(priceValue) || priceValue <= 0) {
      setError("価格を円の整数で入れてください（例: 9000）");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await createListing({
        model_id: sell.model_id,
        other_brand_name: sell.other_brand_name,
        other_model_name: sell.other_model_name,
        other_purpose_id: isOther ? Number(purposeId) : null,
        size_label: size,
        condition_rank: conditionRank,
        price: priceValue,
        predicted_price: predicted,
        purchase_year: year,
        description: description.trim() === "" ? null : description.trim(),
        image_urls: imageUrls,
        size_tag_image_url: sell.size_tag_image_url,
      });
      // replace:「戻る」でこの画面に戻って、同じ出品をもう一度出さないようにする
      navigate(`/sell/done/${res.listing_id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "予期しないエラー");
      setSubmitting(false);
    }
  };

  if (sell === null) {
    return null; // すぐ /sell へ移る
  }
  if (loading) {
    return <p style={{ textAlign: "center" }}>読み込み中…</p>;
  }
  if (loadError !== null) {
    return (
      <p role="alert" style={{ textAlign: "center", color: "crimson" }}>
        {loadError}
      </p>
    );
  }

  // 選んだ表記サイズのサイズ表の行（cm を出すため）
  const chartRow = model?.size_chart.find((row) => row.size_label === sizeLabel) ?? null;
  const uploadedCount = photos.filter((p) => p.url !== null).length;

  return (
    <div style={{ maxWidth: "480px", margin: "32px auto", padding: "0 16px" }}>
      <h1>出品：詳細の入力</h1>

      {/* S-12 で選んだもの（確認用） */}
      <section style={{ display: "flex", gap: "12px", alignItems: "center", marginBottom: "16px" }}>
        <img
          src={sell.size_tag_image_url}
          alt="サイズタグの写真"
          style={{ width: "80px", height: "80px", objectFit: "cover", borderRadius: "4px" }}
        />
        <div>
          {model !== null ? (
            <>
              <div>{model.brand_name}</div>
              <strong>{model.model_name}</strong>
            </>
          ) : (
            <>
              <div>{sell.other_brand_name}</div>
              <strong>{sell.other_model_name}</strong>（一覧にないモデル）
            </>
          )}
        </div>
      </section>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {/* 表記サイズ */}
        <label>
          表記サイズ
          {model !== null ? (
            <select
              required
              value={sizeLabel}
              onChange={(e) => setSizeLabel(e.target.value)}
              style={{ display: "block", width: "100%" }}
            >
              <option value="">選んでください</option>
              {model.size_chart.map((row) => (
                <option key={row.size_label} value={row.size_label}>
                  {row.size_label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              required
              maxLength={SIZE_LABEL_MAX}
              placeholder="タグに書いてあるサイズ（例: 26.5）"
              value={sizeLabel}
              onChange={(e) => setSizeLabel(e.target.value)}
              style={{ display: "block", width: "100%" }}
            />
          )}
        </label>
        {chartRow !== null && <p style={{ margin: 0 }}>このサイズは {chartRow.size_cm.toFixed(1)} cm です</p>}

        {/* 状態 */}
        <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
          <legend>状態</legend>
          {ranks.map((r) => (
            <label key={r.condition_rank} style={{ display: "block" }}>
              <input
                type="radio"
                name="condition_rank"
                value={r.condition_rank}
                required
                checked={conditionRank === r.condition_rank}
                onChange={() => setConditionRank(r.condition_rank)}
              />
              {r.condition_rank}
              {r.description !== "" && r.description !== "未決" && `（${r.description}）`}
            </label>
          ))}
        </fieldset>

        {/* 写真 */}
        <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
          <legend>
            写真（サイズタグとは別に {IMAGES_MIN}〜{IMAGES_MAX} 枚。今 {uploadedCount} 枚）
          </legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", margin: "8px 0" }}>
            {photos.map((p, i) => (
              <div key={p.key} style={{ width: "96px", textAlign: "center", fontSize: "12px" }}>
                <img
                  src={p.previewUrl}
                  alt={`写真 ${i + 1}`}
                  style={{ width: "96px", height: "96px", objectFit: "cover", opacity: p.url ? 1 : 0.5 }}
                />
                {p.error !== null ? (
                  <div style={{ color: "crimson" }}>{p.error}</div>
                ) : p.url === null ? (
                  <div>アップロード中…</div>
                ) : null}
                <button type="button" onClick={() => removePhoto(p.key)}>
                  消す
                </button>
              </div>
            ))}
          </div>
          {photos.length < IMAGES_MAX && (
            <label>
              写真を選ぶ
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                onChange={handlePhotoSelect}
                style={{ display: "block" }}
              />
            </label>
          )}
        </fieldset>

        {/* 購入年度 */}
        <label>
          購入年度（西暦）
          <input
            type="number"
            inputMode="numeric"
            step="1"
            min={PURCHASE_YEAR_MIN}
            max={currentYear}
            required
            placeholder="2023"
            value={purchaseYear}
            onChange={(e) => setPurchaseYear(e.target.value)}
            style={{ display: "block", width: "100%" }}
          />
        </label>

        {/* 用途: モデルありは表示だけ、「その他」は1つ選ぶ */}
        {model !== null ? (
          <p style={{ margin: 0 }}>用途: {model.purpose_names.length > 0 ? model.purpose_names.join("・") : "なし"}</p>
        ) : (
          <label>
            用途
            <select
              required
              value={purposeId}
              onChange={(e) => setPurposeId(e.target.value)}
              style={{ display: "block", width: "100%" }}
            >
              <option value="">選んでください</option>
              {purposes.map((p) => (
                <option key={p.purpose_id} value={p.purpose_id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* 価格 */}
        <div>
          <label>
            価格（円）
            <input
              type="number"
              inputMode="numeric"
              step="1"
              min="1"
              required
              placeholder="9000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              style={{ display: "block", width: "100%" }}
            />
          </label>
          <p style={{ margin: "4px 0 0" }} aria-live="polite">
            {predicting ? (
              "予測価格を計算中…"
            ) : predicted !== null ? (
              <>
                予測価格: <strong>{predicted.toLocaleString()} 円</strong>{" "}
                {price !== String(predicted) && (
                  <button type="button" onClick={() => setPrice(String(predicted))}>
                    この価格にする
                  </button>
                )}
              </>
            ) : predictError !== null ? (
              <span style={{ color: "crimson" }}>予測価格を出せませんでした（{predictError}）</span>
            ) : (
              "表記サイズと状態を選ぶと、予測価格を出します"
            )}
          </p>
        </div>

        {/* 説明文 */}
        <label>
          説明文（任意）
          <textarea
            rows={4}
            placeholder="使った回数・気になるところなど"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{ display: "block", width: "100%" }}
          />
        </label>

        {error !== null && (
          <p role="alert" style={{ color: "crimson", margin: 0 }}>
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? "出品中…" : "出品する"}
        </button>
      </form>
    </div>
  );
}

export default SellDetailsPage;

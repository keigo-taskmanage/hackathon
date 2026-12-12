// 出品の入力欄（docs/03 S-13・S-15、docs/02 5章、docs/05 A-13・A-14・A-31・A-33・A-34・A-35）
// S-13（出品：詳細の入力）と S-15（出品の編集）で同じものを使う。作ったのは front S-13
//
// 入力:
//   表記サイズ … モデルのサイズ表（A-22 の size_chart）から選ぶ。選ぶと cm を出す。「その他」は自由入力で cm は出さない
//   商品名・色 … 任意。予測価格（A-33）にも送る。色は S-12 で読み取った色を initial で最初に入れておける
//   履き口の写真 … S-13 だけ（conditionPhoto）。任意で1枚。選ぶと A-31 で送り、続けて A-38 で状態を判定し、
//                  返った状態を選んだ形にして「AI の判定: B（理由）」を出す。この写真は「写真」の1枚に数える
//   状態 A〜D  … 売り手が選ぶ（A-14）。AI の判定が入っても選び直せる
//   写真       … サイズタグとは別に 3〜9 枚。選んだらすぐ1枚ずつ A-31 でアップロードする
//   購入年度   … 西暦の年
//   用途       … モデルの用途を出すだけ。「その他」のときだけ1つ選ぶ（A-13）
//   価格       … サイズと状態がそろったら A-33 で予測価格を出す（商品名・色も送る）
//   説明文     … 任意
//
// 使い方（S-15 の例）:
//   <ListingForm
//     model={model}                          // A-22 の返事。「その他」なら null
//     other={null}                           // 「その他」なら { brand_name, model_name }
//     sizeTagImageUrl={listing.size_tag_image_url}
//     initial={{ size_label: "26.5", condition_rank: "B", image_urls: [...], purchase_year: 2023, price: 9000, ... }}
//     submitLabel="変更を保存する"
//     onSubmit={async (values) => { await updateListing(listingId, { ...values, ... }); navigate(...); }}
//   />
// onSubmit が ApiError などを投げたら、そのメッセージをボタンの上に出す（画面はそのまま）
// A-14・A-13 の選択肢は、この部品の中で読み込む
import React, { useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import {
  ConditionRankResponse,
  getConditionRanks,
  getPurposes,
  PurposeResponse,
} from "../api/masters";
import { ConditionRank, ModelDetailResponse } from "../api/search";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, predictPrice, uploadImage } from "../api/listings";
import { predictCondition } from "../api/ai";
import { Loading } from "./ui";

// 写真の枚数（サイズタグ以外。docs/05 A-34）
const IMAGES_MIN = 3;
const IMAGES_MAX = 9;
// 「その他」の表記サイズの文字数の上限（docs/05 A-34）
const SIZE_LABEL_MAX = 20;
// 商品名・色の文字数の上限（docs/05 A-34）
const ITEM_NAME_MAX = 200;
const COLOR_MAX = 50;
// 購入年度として受け付けるいちばん古い年（打ち間違いに気づけるようにするための目安）
const PURCHASE_YEAR_MIN = 1980;
// 「その他」の表記サイズを打っている途中で、毎回 A-33 を呼ばないように待つ時間（ミリ秒）
// 商品名・色を打っている途中も同じ
const PREDICT_WAIT_MS = 500;

// 空白だけなら null にする（任意の欄を送るとき）
function orNull(text: string): string | null {
  const t = text.trim();
  return t === "" ? null : t;
}

// 「出品する」を押して、入力の確かめが通ったときに onSubmit へ渡す値
// A-34 / A-35 の項目のうち、この部品で入力するもの（項目名も同じ）
export type ListingFormValues = {
  size_label: string;
  condition_rank: ConditionRank;
  image_urls: string[]; // サイズタグ以外の写真。3〜9枚
  purchase_year: number;
  other_purpose_id: number | null; // 「その他」のときだけ値が入る
  price: number; // 円
  predicted_price: number | null; // 画面に出した予測価格（取れなかったときは null）。A-35 では送らない
  description: string | null; // 空なら null
  item_name: string | null; // 商品名。空なら null
  color: string | null; // 色。空なら null
};

// 最初に入れておく値（S-15 で今の出品の中身を入れる）。どれも省いてよい
export type ListingFormInitial = {
  size_label?: string;
  condition_rank?: ConditionRank;
  image_urls?: string[]; // アップロード済みの URL
  purchase_year?: number;
  other_purpose_id?: number | null;
  price?: number;
  description?: string | null;
  item_name?: string | null;
  color?: string | null; // S-13 では S-12 で読み取った色（state.color）
};

export type ListingFormProps = {
  model: ModelDetailResponse | null; // A-22 の返事。null なら「その他」
  other: { brand_name: string; model_name: string } | null; // 「その他」のときの名前（表示用）
  sizeTagImageUrl: string; // サイズタグの写真（表示用）
  initial?: ListingFormInitial;
  submitLabel: string; // ボタンの文字（例: 「出品する」「変更を保存する」）
  submittingLabel?: string; // 送っている間のボタンの文字
  conditionPhoto?: boolean; // true なら「履き口の写真」の欄を出し、A-38 で状態を判定する（S-13 だけ。S-15 では判定しない）
  onSubmit: (values: ListingFormValues) => Promise<void>;
};

// アップロードした（している）写真1枚分
type Photo = {
  key: number; // 画面の中で見分けるための番号
  previewUrl: string; // 画面に出すための URL（手元のファイルなら blob:、アップロード済みならその URL）
  url: string | null; // A-31 が返した URL。アップロード中・失敗は null
  error: string | null;
};

// 履き口の写真の判定（A-38）の進み具合
type HeelJudge =
  | { kind: "none" } // まだ判定していない（アップロード中・失敗も含む）
  | { kind: "judging" } // 判定中…
  | { kind: "done"; rank: ConditionRank; reason: string } // 判定できた
  | { kind: "failed" }; // 判定できなかった（null・503 など）

// 写真のファイルを画面で先に確かめる（A-31 で送れるのは JPEG・PNG、10MB まで）。問題がなければ null
function checkImageFile(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return "JPEG か PNG の写真だけ送れます";
  if (file.size > IMAGE_MAX_BYTES) return "1枚 10MB までです";
  return null;
}

function ListingForm({
  model,
  other,
  sizeTagImageUrl,
  initial = {},
  submitLabel,
  submittingLabel = "送信中…",
  conditionPhoto = false,
  onSubmit,
}: ListingFormProps) {
  const isOther = model === null;
  const modelId = model?.model_id ?? null;

  // 選択肢（A-14・A-13）
  const [ranks, setRanks] = useState<ConditionRankResponse[]>([]);
  const [purposes, setPurposes] = useState<PurposeResponse[]>([]);

  const photoKey = useRef(0);
  const heelKey = useRef(0); // いま判定を待っている履き口の写真の key
  // 入力欄の中身（input の値は文字列で持ち、送るときに数値にする）
  const [sizeLabel, setSizeLabel] = useState(initial.size_label ?? "");
  const [conditionRank, setConditionRank] = useState<ConditionRank | "">(initial.condition_rank ?? "");
  const [photos, setPhotos] = useState<Photo[]>(() =>
    (initial.image_urls ?? []).map((url) => {
      photoKey.current += 1;
      return { key: photoKey.current, previewUrl: url, url, error: null };
    })
  );
  const [purchaseYear, setPurchaseYear] = useState(
    initial.purchase_year !== undefined ? String(initial.purchase_year) : ""
  );
  const [purposeId, setPurposeId] = useState(
    initial.other_purpose_id !== undefined && initial.other_purpose_id !== null ? String(initial.other_purpose_id) : ""
  );
  const [price, setPrice] = useState(initial.price !== undefined ? String(initial.price) : "");
  const [description, setDescription] = useState(initial.description ?? "");
  // 履き口の写真（S-13 だけ）と、その判定（A-38）
  const [heelPhoto, setHeelPhoto] = useState<Photo | null>(null);
  const [heelJudge, setHeelJudge] = useState<HeelJudge>({ kind: "none" });
  const [itemName, setItemName] = useState(initial.item_name ?? "");
  const [color, setColor] = useState(initial.color ?? "");
  // 予測価格に使う商品名・色。打ち終わるまで少し待ってから入れる（1文字ごとに A-33 を呼ばないため）
  const [predictItemName, setPredictItemName] = useState(orNull(initial.item_name ?? ""));
  const [predictColor, setPredictColor] = useState(orNull(initial.color ?? ""));

  // 予測価格（A-33）
  const [predicted, setPredicted] = useState<number | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const currentYear = new Date().getFullYear();

  // 開いたとき: 状態ランクと用途の選択肢を読み込む
  useEffect(() => {
    let active = true; // 読み込み中に画面を離れたら、何もしない
    Promise.all([getConditionRanks(), getPurposes()])
      .then(([rankList, purposeList]) => {
        if (!active) return;
        setRanks(rankList);
        setPurposes(purposeList);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof ApiError ? err.message : "予期しないエラー");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // 商品名・色を打ち終わったら（少し待ってから）、予測価格に使う値を入れ替える
  useEffect(() => {
    const timer = setTimeout(() => {
      setPredictItemName(orNull(itemName));
      setPredictColor(orNull(color));
    }, PREDICT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [itemName, color]);

  // サイズと状態がそろったら、予測価格（A-33）を取り直す。商品名・色が変わったときも取り直す
  useEffect(() => {
    if (sizeLabel.trim() === "" || conditionRank === "") {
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
          model_id: modelId,
          size_label: sizeLabel.trim(),
          condition_rank: conditionRank,
          item_name: predictItemName,
          color: predictColor,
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
  }, [sizeLabel, conditionRank, modelId, isOther, predictItemName, predictColor]);

  // 写真を選んだとき: 1枚ずつ A-31 でアップロードする
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // 同じファイルをもう一度選べるように空にする
    if (files.length === 0) return;

    const room = IMAGES_MAX - photos.length - (heelPhoto !== null ? 1 : 0); // 履き口の写真も1枚に数える
    if (files.length > room) {
      setError(`写真は ${IMAGES_MAX} 枚までです（あと ${room} 枚選べます）`);
      return;
    }
    setError(null);

    // 先に画面に並べ、アップロードが終わったものから URL を入れる
    const added: { photo: Photo; file: File }[] = files.map((file) => {
      photoKey.current += 1;
      return {
        file,
        photo: { key: photoKey.current, previewUrl: URL.createObjectURL(file), url: null, error: checkImageFile(file) },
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

  // 履き口の写真を選んだとき: A-31 でアップロードし、続けて A-38 で状態を判定する
  const handleHeelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じファイルをもう一度選べるように空にする
    if (!file) return;
    if (heelPhoto === null && photos.length >= IMAGES_MAX) {
      setError(`写真は ${IMAGES_MAX} 枚までです（履き口の写真も1枚に数えます）`);
      return;
    }
    setError(null);
    if (heelPhoto !== null && heelPhoto.previewUrl.startsWith("blob:")) URL.revokeObjectURL(heelPhoto.previewUrl);

    photoKey.current += 1;
    const key = photoKey.current;
    heelKey.current = key; // これより前に選んだ写真の返事は、もう使わない
    const fileError = checkImageFile(file);
    setHeelPhoto({ key, previewUrl: URL.createObjectURL(file), url: null, error: fileError });
    setHeelJudge({ kind: "none" });
    if (fileError !== null) return;

    // 待っている間に別の写真を選び直した・消したときは、古い返事を使わない
    const isCurrent = () => heelKey.current === key;

    let url: string;
    try {
      url = (await uploadImage(file)).url;
    } catch (err) {
      if (!isCurrent()) return;
      const message = err instanceof ApiError ? err.message : "アップロードできませんでした";
      setHeelPhoto((cur) => (cur && cur.key === key ? { ...cur, error: message } : cur));
      return;
    }
    if (!isCurrent()) return;
    setHeelPhoto((cur) => (cur && cur.key === key ? { ...cur, url } : cur));

    setHeelJudge({ kind: "judging" });
    try {
      const res = await predictCondition({ image_url: url });
      if (!isCurrent()) return;
      if (res.condition_rank === null) {
        setHeelJudge({ kind: "failed" });
        return;
      }
      // 判定した状態を選んだ形にする（売り手はあとで選び直せる）
      setConditionRank(res.condition_rank);
      setHeelJudge({ kind: "done", rank: res.condition_rank, reason: res.reason });
    } catch {
      // 503 AI_UNAVAILABLE などは、売り手に選んでもらう（docs/05 1.7）
      if (isCurrent()) setHeelJudge({ kind: "failed" });
    }
  };

  const removeHeelPhoto = () => {
    heelKey.current = 0; // 判定中なら、その返事を使わない
    if (heelPhoto !== null && heelPhoto.previewUrl.startsWith("blob:")) URL.revokeObjectURL(heelPhoto.previewUrl);
    setHeelPhoto(null);
    setHeelJudge({ kind: "none" });
  };

  const removePhoto = (key: number) => {
    setPhotos((cur) => {
      const target = cur.find((p) => p.key === key);
      // 手元のファイルを画面に出すために作った URL を片付ける
      if (target && target.previewUrl.startsWith("blob:")) URL.revokeObjectURL(target.previewUrl);
      return cur.filter((p) => p.key !== key);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // ページの再読み込みを止める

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
    // 履き口の写真も出品の写真の1枚にする（先頭に入れる）
    const allPhotos = heelPhoto !== null ? [heelPhoto, ...photos] : photos;
    if (allPhotos.some((p) => p.url === null && p.error === null)) {
      setError("写真をアップロードしています。終わるまで待ってください");
      return;
    }
    if (allPhotos.some((p) => p.error !== null)) {
      setError("アップロードできなかった写真を消してください");
      return;
    }
    if (heelJudge.kind === "judging") {
      setError("履き口の写真で状態を判定しています。終わるまで待ってください");
      return;
    }
    const imageUrls = allPhotos.map((p) => p.url as string);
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
      await onSubmit({
        size_label: size,
        condition_rank: conditionRank,
        image_urls: imageUrls,
        purchase_year: year,
        other_purpose_id: isOther ? Number(purposeId) : null,
        price: priceValue,
        predicted_price: predicted,
        description: orNull(description),
        item_name: orNull(itemName),
        color: orNull(color),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "予期しないエラー");
    }
    setSubmitting(false);
  };

  if (loading) {
    return <Loading />;
  }
  if (loadError !== null) {
    return (
      <p role="alert" className="error-box">
        {loadError}
      </p>
    );
  }

  // 選んだ表記サイズのサイズ表の行（cm を出すため）
  const chartRow = model?.size_chart.find((row) => row.size_label === sizeLabel) ?? null;
  const uploadedCount = photos.filter((p) => p.url !== null).length + (heelPhoto?.url ? 1 : 0);
  const photoRoom = IMAGES_MAX - photos.length - (heelPhoto !== null ? 1 : 0);

  // 見た目は docs/11 S-13（styles/pages.css の lf-*）
  return (
    <>
      {/* 選んだモデルとサイズタグの写真（確認用） */}
      <section className="lf-summary">
        <img src={sizeTagImageUrl} alt="サイズタグの写真" className="photo photo-cover lf-summary-photo" />
        <div className="lf-summary-names">
          {model !== null ? (
            <>
              <div className="note">{model.brand_name}</div>
              <strong>{model.model_name}</strong>
            </>
          ) : (
            <>
              <div className="note">{other?.brand_name}</div>
              <strong>{other?.model_name}</strong>（一覧にないモデル）
            </>
          )}
        </div>
      </section>

      <form onSubmit={handleSubmit} className="lf-form">
        {/* 表記サイズ */}
        <div className="lf-size">
          <label className="field lf-size-field">
            <span className="field-label">表記サイズ</span>
            {model !== null ? (
              <select required className="select" value={sizeLabel} onChange={(e) => setSizeLabel(e.target.value)}>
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
                className="input"
                value={sizeLabel}
                onChange={(e) => setSizeLabel(e.target.value)}
              />
            )}
          </label>
          {chartRow !== null && <p className="lf-size-cm num">このサイズは {chartRow.size_cm.toFixed(1)} cm です</p>}
        </div>

        {/* 商品名・色（任意） */}
        <label className="field">
          <span className="field-label">商品名（任意）</span>
          <input
            type="text"
            maxLength={ITEM_NAME_MAX}
            placeholder="例: Samba OG ホワイト/ブラック（色・コラボ名なども）"
            className="input"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">色（任意）</span>
          <input
            type="text"
            maxLength={COLOR_MAX}
            placeholder="例: ホワイト/ブラック"
            className="input"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>

        {/* 履き口の写真（S-13 だけ）。選ぶと A-38 で状態を判定する */}
        {conditionPhoto && (
          <fieldset className="form-fieldset">
            <legend className="field-label">履き口の写真（任意）</legend>
            <p className="note">
              かかとの内側（足首が当たるところ）を撮ってください。AI が状態を判定します。この写真は出品の写真の1枚にもなります
            </p>
            <div className="dropzone">
              <label className="lf-photo-pick">
                {heelPhoto === null ? "履き口の写真を選ぶ" : "履き口の写真を選び直す"}
                <input type="file" accept="image/jpeg,image/png" onChange={handleHeelSelect} />
              </label>
            </div>
            {heelPhoto !== null && (
              <ul className="lf-photos">
                <li className="lf-photo">
                  <img
                    src={heelPhoto.previewUrl}
                    alt="履き口の写真"
                    className={heelPhoto.url ? "photo photo-cover lf-photo-img" : "photo photo-cover lf-photo-img is-uploading"}
                  />
                  {heelPhoto.error !== null ? (
                    <div className="error-text lf-photo-status">{heelPhoto.error}</div>
                  ) : heelPhoto.url === null ? (
                    <div className="note lf-photo-status">アップロード中…</div>
                  ) : null}
                  <button type="button" onClick={removeHeelPhoto} className="btn btn-plain btn-sm lf-photo-remove">
                    消す
                  </button>
                </li>
              </ul>
            )}
            <div aria-live="polite">
              {heelJudge.kind === "judging" ? (
                <p className="note">判定中…</p>
              ) : heelJudge.kind === "done" ? (
                <p className="notice notice-good">
                  AI の判定: {heelJudge.rank}
                  {heelJudge.reason !== "" && `（${heelJudge.reason}）`}
                  <span className="notice-sub">。違うときは、下の「状態」で選び直してください</span>
                </p>
              ) : heelJudge.kind === "failed" ? (
                <p className="notice notice-warn">判定できませんでした。状態を選んでください</p>
              ) : null}
            </div>
          </fieldset>
        )}

        {/* 状態 */}
        <fieldset className="form-fieldset">
          <legend className="field-label">状態</legend>
          <div className="lf-ranks">
            {ranks.map((r) => (
              <label key={r.condition_rank} className="choice choice-button">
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
          </div>
        </fieldset>

        {/* 写真 */}
        <fieldset className="form-fieldset">
          <legend className="field-label num">
            写真（サイズタグとは別に {IMAGES_MIN}〜{IMAGES_MAX} 枚。今 {uploadedCount} 枚）
          </legend>
          {photoRoom > 0 && (
            <div className="dropzone">
              <label className="lf-photo-pick">
                写真を選ぶ
                <input type="file" accept="image/jpeg,image/png" multiple onChange={handlePhotoSelect} />
              </label>
            </div>
          )}
          {photos.length > 0 && (
            <ul className="lf-photos">
              {photos.map((p, i) => (
                <li key={p.key} className="lf-photo">
                  <img
                    src={p.previewUrl}
                    alt={`写真 ${i + 1}`}
                    className={p.url ? "photo photo-cover lf-photo-img" : "photo photo-cover lf-photo-img is-uploading"}
                  />
                  {p.error !== null ? (
                    <div className="error-text lf-photo-status">{p.error}</div>
                  ) : p.url === null ? (
                    <div className="note lf-photo-status">アップロード中…</div>
                  ) : null}
                  <button type="button" onClick={() => removePhoto(p.key)} className="btn btn-plain btn-sm lf-photo-remove">
                    消す
                  </button>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {/* 購入年度 */}
        <label className="field">
          <span className="field-label">購入年度（西暦）</span>
          <input
            type="number"
            inputMode="numeric"
            step="1"
            min={PURCHASE_YEAR_MIN}
            max={currentYear}
            required
            placeholder="2023"
            className="input num lf-year"
            value={purchaseYear}
            onChange={(e) => setPurchaseYear(e.target.value)}
          />
        </label>

        {/* 用途: モデルありは表示だけ、「その他」は1つ選ぶ */}
        {model !== null ? (
          <p className="text lf-purpose">用途: {model.purpose_names.length > 0 ? model.purpose_names.join("・") : "なし"}</p>
        ) : (
          <label className="field">
            <span className="field-label">用途</span>
            <select required className="select" value={purposeId} onChange={(e) => setPurposeId(e.target.value)}>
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
        <div className="field">
          <label className="field">
            <span className="field-label">価格（円）</span>
            <input
              type="number"
              inputMode="numeric"
              step="1"
              min="1"
              required
              placeholder="9000"
              className="input num lf-price"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <div aria-live="polite" className="lf-predict">
            {predicting ? (
              <p className="note">予測価格を計算中…</p>
            ) : predicted !== null ? (
              <div className="notice notice-good lf-predict-box">
                <p className="num">
                  予測価格: <strong>{predicted.toLocaleString()} 円</strong>
                </p>
                {price !== String(predicted) && (
                  <button type="button" onClick={() => setPrice(String(predicted))} className="btn btn-sm lf-predict-apply">
                    この価格にする
                  </button>
                )}
              </div>
            ) : predictError !== null ? (
              <p className="error-text">予測価格を出せませんでした（{predictError}）</p>
            ) : (
              <p className="note">表記サイズと状態を選ぶと、予測価格を出します</p>
            )}
          </div>
        </div>

        {/* 説明文 */}
        <label className="field">
          <span className="field-label">説明文（任意）</span>
          <textarea
            rows={4}
            placeholder="使った回数・気になるところなど"
            className="input lf-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <div className="form-submit">
          {error !== null && (
            <p role="alert" className="error-box">
              {error}
            </p>
          )}
          <button type="submit" disabled={submitting} className="btn btn-primary btn-lg btn-block">
            {submitting ? submittingLabel : submitLabel}
          </button>
        </div>
      </form>
    </>
  );
}

export default ListingForm;

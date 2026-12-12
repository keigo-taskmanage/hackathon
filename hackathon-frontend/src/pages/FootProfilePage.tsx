// S-09 足の情報の登録・編集（docs/03 S-09・2.3、docs/05 A-03〜A-07・A-11・A-12）
//
// 入力は3つで、どれも必須:
//   1. 足長（cm）               → A-04（saveFootProfile）
//   2. 足幅（普通 / 幅広）       → A-04
//   3. 普段の靴のブランド・モデル・サイズ → A-06（createReferenceShoe）。今は1人1足なので、古い靴は A-07 で消す
//      モデルはブランドを選ぶと A-12 で一覧を取る。「一覧にない」なら model_id は null で送る
//      （ホームのおすすめ A-61 は、この model_id でグループを決める）
//      タグの写真を選ぶと A-31 → A-32（recognizeSizeTag）で読み取り、読めた値を最初に入れる（会員が直せる）
//      写真は読み取りにだけ使い、普段の靴には保存しない。AI が使えない（503）ときは手で選ぶ
//
// ここへ来る道は2つあり、保存した後の進む先が違う（docs/03 2.3）:
//   - 会員登録・ログインの流れ（state.from がある）→ from へ戻る
//   - マイページから開いた（state.from がない）   → /mypage
import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import { BrandModelResponse, BrandResponse, getBrandModels, getBrands } from "../api/masters";
import {
  createReferenceShoe,
  deleteReferenceShoe,
  getFootProfile,
  getReferenceShoes,
  ReferenceShoeResponse,
  saveFootProfile,
} from "../api/users";
import { recognizeSizeTag } from "../api/ai";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, ModelCreateRequest, createModel, uploadImage } from "../api/listings";
import { Loading, Page } from "../components/ui";

const PAGE_PATH = "/mypage/foot-profile";

// 普段の靴のブランドは adidas・NIKE・asics・New Balance だけ（docs/03 S-09）。A-11 は登山のブランドも返すので、名前で絞る
const REFERENCE_BRAND_NAMES = ["adidas", "nike", "asics", "new balance"];

// モデルの選択肢で「一覧にない」を表す値（model_id は null で送る）
const MODEL_NOT_LISTED = "none";

// 足長として受け付ける範囲（cm）。mm で入れてしまった（例: 265）のに気づけるようにする
const FOOT_LENGTH_MIN = 10;
const FOOT_LENGTH_MAX = 40;

// state.from があればそれを返す。なければ null（＝マイページから開いた）
function getFrom(state: unknown): string | null {
  if (state && typeof state === "object" && "from" in state && typeof state.from === "string") {
    return state.from;
  }
  return null;
}

function FootProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = getFrom(location.state);

  // 入力欄の中身（input の値は文字列で持ち、送るときに数値にする）
  const [footLength, setFootLength] = useState("");
  const [footWidth, setFootWidth] = useState<"normal" | "wide" | "">("");
  const [brandId, setBrandId] = useState("");
  // "" = 未選択 ／ MODEL_NOT_LISTED = 一覧にない ／ それ以外 = model_id
  const [modelChoice, setModelChoice] = useState("");
  const [sizeLabel, setSizeLabel] = useState("");

  const [brands, setBrands] = useState<BrandResponse[]>([]);
  // 選んだブランドのモデル（A-12）。読み込み中は null
  const [models, setModels] = useState<BrandModelResponse[] | null>([]);
  // 最後に読みに行ったブランド。ブランドを続けて変えたとき、古い返事で上書きしないため
  const modelsFor = useRef("");
  // 今登録されている普段の靴（保存するときに、古いものを消すために覚えておく）
  const [savedShoes, setSavedShoes] = useState<ReferenceShoeResponse[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // タグの写真からの読み取り（A-31 → A-32）
  const [reading, setReading] = useState<"" | "upload" | "recognize">("");
  const [notice, setNotice] = useState<{ kind: "good" | "warn"; text: string } | null>(null);
  // 読んだモデルが一覧にないとき、「新しいモデルとして登録する」（A-37）で送る値
  const [newModel, setNewModel] = useState<ModelCreateRequest | null>(null);
  const [creating, setCreating] = useState(false);

  // A-12 でブランドのモデルを読み込む
  const loadModels = async (id: string) => {
    modelsFor.current = id;
    if (id === "") {
      setModels([]);
      return;
    }
    setModels(null);
    try {
      const list = await getBrandModels(Number(id));
      if (modelsFor.current === id) setModels(list);
    } catch (err) {
      if (modelsFor.current !== id) return;
      setModels([]);
      setError(err instanceof ApiError ? err.message : "モデルの一覧を読み込めませんでした");
    }
  };

  const handleBrandChange = (id: string) => {
    setBrandId(id);
    setModelChoice(""); // ほかのブランドのモデルは選べないので、選び直してもらう
    void loadModels(id);
  };

  // A-32 の結果を入力欄に入れる。入れるのは最初だけで、会員が後から直せる
  const recognize = async (imageUrl: string) => {
    setReading("recognize");
    try {
      const r = await recognizeSizeTag({ image_url: imageUrl });
      if (r.size_label !== null) setSizeLabel(r.size_label);
      const sizeText = r.size_label !== null ? `サイズ ${r.size_label} cm` : null;
      // 選べるのは4つのブランドだけ。それ以外のブランドが読めても入れない
      const brand = r.brand_id !== null ? brands.find((b) => b.brand_id === r.brand_id) : undefined;
      if (brand && r.model_id !== null) {
        setBrandId(String(brand.brand_id));
        setModelChoice(String(r.model_id));
        void loadModels(String(brand.brand_id));
        const read = [`${brand.name} ${r.model_name ?? ""}`.trim(), sizeText].filter(Boolean).join("・");
        setNotice({ kind: "good", text: `タグから読み取りました（${read}）。違うときは選び直してください` });
      } else if (brand) {
        handleBrandChange(String(brand.brand_id));
        if (r.model_name) {
          setNewModel({ brand_id: brand.brand_id, name: r.model_name, model_code: r.model_code });
          setNotice({
            kind: "warn",
            text: `「${r.model_name}」はモデルの一覧にありません。新しいモデルとして登録するか、「一覧にない」を選んでください`,
          });
        } else {
          setNotice({ kind: "warn", text: "ブランドだけ読み取りました。モデルを選んでください" });
        }
      } else if (r.brand_name) {
        setNotice({
          kind: "warn",
          text: `ブランド「${r.brand_name}」は選べません。adidas・NIKE・asics・New Balance の靴を入れてください`,
        });
      } else {
        setNotice({
          kind: "warn",
          text: sizeText ? `${sizeText}だけ読み取りました。ブランドとモデルを選んでください` : "読み取れませんでした。手で選んでください",
        });
      }
    } catch (err) {
      // 503 AI_UNAVAILABLE など: 手で選ぶ（docs/05 1.2）
      setNotice({ kind: "warn", text: "読み取れませんでした。手で選んでください" });
    }
    setReading("");
  };

  // タグの写真を選んだら、A-31 で送ってから A-32 で読み取る
  const handleTagFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を選び直しても動くように
    if (!file) return;
    // 送れない写真は、送る前に止める（docs/05 A-31: JPEG・PNG、10MB まで）
    if (!IMAGE_TYPES.includes(file.type)) {
      setNotice({ kind: "warn", text: "写真は JPEG か PNG にしてください" });
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      setNotice({ kind: "warn", text: "写真は 10MB までにしてください" });
      return;
    }
    setNotice(null);
    setNewModel(null);
    setReading("upload");
    try {
      const res = await uploadImage(file);
      await recognize(res.url);
    } catch (err) {
      setNotice({ kind: "warn", text: "写真を送れませんでした。手で選んでください" });
      setReading("");
    }
  };

  // 「新しいモデルとして登録する」: A-37 で足し、そのモデルを選んだ形にする（S-12 と同じ）
  const handleCreateModel = async () => {
    if (!newModel) return;
    setCreating(true);
    try {
      const m = await createModel(newModel);
      if (String(m.brand_id) === modelsFor.current) {
        setModels((prev) =>
          prev === null || prev.some((x) => x.model_id === m.model_id)
            ? prev
            : [...prev, { model_id: m.model_id, name: m.name, model_code: m.model_code ?? "", purpose_ids: [] }]
        );
      }
      setModelChoice(String(m.model_id));
      setNewModel(null);
      setNotice({ kind: "good", text: `「${m.name}」を新しいモデルとして登録しました（未確認のモデル）` });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "モデルを登録できませんでした");
    }
    setCreating(false);
  };

  // 開いたとき: ログインを確かめ、今の足の情報・普段の靴・ブランドの一覧を読み込む
  useEffect(() => {
    let active = true; // 読み込み中に画面を離れたら、何もしない
    (async () => {
      if (!auth) {
        setError("ログインの準備ができていません（Firebase の設定がありません）");
        setLoading(false);
        return;
      }
      // ページを開いた直後は、前回のログインを Firebase が思い出している途中なので、終わるまで待つ
      await auth.authStateReady();
      if (!active) return;
      if (!auth.currentUser) {
        // 未ログイン: ログインしたらここへ戻ってもらう（docs/03 2.3）
        navigate("/login", { replace: true, state: { from: PAGE_PATH } });
        return;
      }
      try {
        // 3つは互いに関係ないので、同時に呼ぶ
        const [profile, shoes, allBrands] = await Promise.all([
          getFootProfile(),
          getReferenceShoes(),
          getBrands(),
        ]);
        if (!active) return;
        setBrands(allBrands.filter((b) => REFERENCE_BRAND_NAMES.includes(b.name.toLowerCase())));
        setSavedShoes(shoes);
        // 登録済みなら入力欄に入れておく（編集のとき）
        if (profile.foot_length !== null) setFootLength(profile.foot_length.toFixed(1));
        if (profile.foot_width !== null) setFootWidth(profile.foot_width);
        if (shoes.length > 0) {
          const shoe = shoes[0];
          setBrandId(String(shoe.brand_id));
          // model_id が返らない（モデルを足す前に登録した靴）ときは、選び直してもらう
          if (shoe.model_id === null) setModelChoice(MODEL_NOT_LISTED);
          else if (shoe.model_id !== undefined) setModelChoice(String(shoe.model_id));
          setSizeLabel(shoe.size_label);
          void loadModels(String(shoe.brand_id));
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.code === "USER_NOT_REGISTERED") {
          // Firebase にはいるが A-01 がまだ。ニックネームの入力へ（docs/05 1.1）
          navigate("/signup", { replace: true, state: { from: from ?? "/" } });
          return;
        }
        setError(err instanceof ApiError ? err.message : "予期しないエラー");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // 開いたときに1回だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // ページの再読み込みを止める

    // 入力を確かめる（3つとも必須）
    const length = Number(footLength);
    if (footLength.trim() === "" || Number.isNaN(length)) {
      setError("足長を cm で入れてください（例: 26.5）");
      return;
    }
    if (length < FOOT_LENGTH_MIN || length > FOOT_LENGTH_MAX) {
      setError(`足長は ${FOOT_LENGTH_MIN}〜${FOOT_LENGTH_MAX} cm の間で入れてください（mm ではなく cm です）`);
      return;
    }
    if (footWidth === "") {
      setError("足幅を選んでください");
      return;
    }
    if (brandId === "") {
      setError("普段履いている靴のブランドを選んでください");
      return;
    }
    if (modelChoice === "") {
      setError("普段履いている靴のモデルを選んでください（一覧になければ「一覧にない」）");
      return;
    }
    const size = Number(sizeLabel);
    if (sizeLabel.trim() === "" || Number.isNaN(size) || size <= 0) {
      setError("普段履いている靴のサイズを cm で入れてください（例: 27.0）");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      // 1. 足長・足幅（A-04）。cm は小数第1位までにそろえる（docs/05 1.6）
      await saveFootProfile({ foot_length: Math.round(length * 10) / 10, foot_width: footWidth });

      // 2. 普段の靴（今は1人1足）。前と同じなら何もしない
      const newShoe = {
        brand_id: Number(brandId),
        model_id: modelChoice === MODEL_NOT_LISTED ? null : Number(modelChoice),
        size_label: size.toFixed(1),
      };
      const unchanged =
        savedShoes.length === 1 &&
        savedShoes[0].brand_id === newShoe.brand_id &&
        savedShoes[0].model_id === newShoe.model_id &&
        savedShoes[0].size_label === newShoe.size_label;
      if (!unchanged) {
        // 先に足してから古いものを消す（途中で失敗しても「0足」にならないように）
        const created = await createReferenceShoe(newShoe);
        for (const old of savedShoes) {
          await deleteReferenceShoe(old.reference_shoe_id);
        }
        setSavedShoes([created]);
      }

      // 3. 進む先（docs/03 2.3）。replace:「戻る」でこの画面に戻ってこないようにする
      navigate(from ?? "/mypage", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "予期しないエラー");
      setSubmitting(false);
    }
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
        <h1 className="h1 mb-0">足の情報</h1>
        <p className="text text-secondary form-lead">あなたの足に合う靴を探すために使います。3つとも入れてください。</p>

        <form onSubmit={handleSubmit} className="form-sections">
          {/* 1. 足長 */}
          <div>
            <label className="field">
              <span className="field-label">足長（cm）</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min={FOOT_LENGTH_MIN}
                max={FOOT_LENGTH_MAX}
                required
                placeholder="26.5"
                className="input num foot-length-input"
                value={footLength}
                onChange={(e) => setFootLength(e.target.value)}
              />
            </label>
            <details className="foot-howto">
              <summary className="link">足長の測り方</summary>
              <ol className="note">
                <li>紙を壁にぴったり付けて床に置き、かかとを壁に付けて立つ</li>
                <li>いちばん長い指の先に、床と垂直に印を付ける</li>
                <li>壁から印までの長さを測る。左右で違うときは長いほうを入れる</li>
              </ol>
            </details>
          </div>

          {/* 2. 足幅 */}
          <fieldset className="field form-fieldset">
            <legend className="field-label">足幅</legend>
            <div className="choice-row">
              <label className="choice choice-button foot-width-choice">
                <input
                  type="radio"
                  name="foot_width"
                  value="normal"
                  required
                  checked={footWidth === "normal"}
                  onChange={() => setFootWidth("normal")}
                />
                普通
              </label>
              <label className="choice choice-button foot-width-choice">
                <input
                  type="radio"
                  name="foot_width"
                  value="wide"
                  checked={footWidth === "wide"}
                  onChange={() => setFootWidth("wide")}
                />
                幅広
              </label>
            </div>
          </fieldset>

          {/* 3. 普段の靴 */}
          <fieldset className="field form-fieldset">
            <legend className="field-label">普段履いている靴（1足）</legend>
            <div className="field">
              <label htmlFor="foot-tag-file" className="field-label">
                サイズタグの写真から読み取る（任意）
              </label>
              <p className="note">
                今履いている靴の内側にあるサイズの表示を撮ると、ブランド・モデル・サイズを入れておきます。写真は読み取りにだけ使い、保存しません（JPEG・PNG、10MB まで）
              </p>
              <div className="dropzone">
                <input
                  id="foot-tag-file"
                  type="file"
                  accept="image/jpeg,image/png"
                  capture="environment"
                  onChange={handleTagFile}
                  disabled={reading !== "" || submitting}
                />
              </div>
              {reading === "upload" && <Loading>アップロード中…</Loading>}
              {reading === "recognize" && <Loading>タグを読み取り中…</Loading>}
              {notice && reading === "" && (
                <div className={`notice ${notice.kind === "good" ? "notice-good" : "notice-warn"}`} role="status">
                  <p className="mt-0 mb-0">{notice.text}</p>
                  {newModel && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCreateModel}
                      disabled={creating}
                    >
                      {creating ? "登録中…" : "新しいモデルとして登録する"}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="foot-shoe">
              <label className="field foot-shoe-brand">
                <span className="field-label">ブランド</span>
                <select required className="select" value={brandId} onChange={(e) => handleBrandChange(e.target.value)}>
                  <option value="">選んでください</option>
                  {brands.map((b) => (
                    <option key={b.brand_id} value={b.brand_id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field foot-shoe-brand">
                <span className="field-label">モデル</span>
                <select
                  required
                  className="select"
                  value={modelChoice}
                  disabled={brandId === "" || models === null}
                  onChange={(e) => setModelChoice(e.target.value)}
                >
                  <option value="">
                    {brandId === "" ? "先にブランドを選んでください" : models === null ? "読み込み中…" : "選んでください"}
                  </option>
                  {(models ?? []).map((m) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.name}
                    </option>
                  ))}
                  <option value={MODEL_NOT_LISTED}>一覧にない</option>
                </select>
              </label>
              <label className="field foot-shoe-size">
                <span className="field-label">サイズ（cm）</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="10"
                  max="40"
                  required
                  placeholder="27.0"
                  className="input num"
                  value={sizeLabel}
                  onChange={(e) => setSizeLabel(e.target.value)}
                />
              </label>
            </div>
          </fieldset>

          <div className="form-submit">
            {error !== null && (
              <p role="alert" className="error-box">
                {error}
              </p>
            )}
            <button type="submit" disabled={submitting || reading !== "" || creating} className="btn btn-primary foot-submit">
              {submitting ? "保存中…" : "保存する"}
            </button>
          </div>
        </form>
      </div>
    </Page>
  );
}

export default FootProfilePage;

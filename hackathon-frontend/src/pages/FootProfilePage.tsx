// S-09 足の情報の登録・編集（docs/03 S-09・2.3、docs/05 A-03〜A-07・A-11・A-12）
//
// 入力は3つで、どれも必須:
//   1. 足長（cm）               → A-04（saveFootProfile）
//   2. 足幅（普通 / 幅広）       → A-04
//   3. 普段の靴のブランド・モデル・サイズ → A-06（createReferenceShoe）。今は1人1足なので、古い靴は A-07 で消す
//      モデルはブランドを選ぶと A-12 で一覧を取る。「一覧にない」なら model_id は null で送る
//      （ホームのおすすめ A-61 は、この model_id でグループを決める）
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
            <button type="submit" disabled={submitting} className="btn btn-primary foot-submit">
              {submitting ? "保存中…" : "保存する"}
            </button>
          </div>
        </form>
      </div>
    </Page>
  );
}

export default FootProfilePage;

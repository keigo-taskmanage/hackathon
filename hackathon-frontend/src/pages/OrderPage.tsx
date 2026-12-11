// S-11 取引画面（docs/03 4章 S-11、docs/05 A-42〜A-45）
// S-06「取引画面へ」とマイページ（S-10）から開く。URL は /orders/:orderId
//
// 出すボタンは、自分の役割（my_role）と取引の状態（status）で変える（docs/03 S-11 の表）:
//   status      | 売り手（seller）   | 買い手（buyer）
//   purchased   | 「発送した」ボタン  | 待つ
//   shipped     | 待つ              | 「受け取った」ボタン
//   delivered   | —                 | フィット報告（長さ・幅を5段階から選ぶ）
//
// フィット報告はスキップできる。到着済みの後、報告するまで「フィット報告をお願いします」と出す。
// 報告した後は選んだ内容を出すだけで、変更はできない
//
// ボタンを押すと A-43〜A-45 を呼び、返ってきた値で画面をそのまま書き換える（docs/05 A-42〜A-44）
import { ReactNode, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import {
  createFitReport,
  deliverOrder,
  FitValue,
  getOrder,
  OrderDetailResponse,
  OrderStatus,
  shipOrder,
} from "../api/orders";
import { BackLink, Loading, NoPhoto, Page } from "../components/ui";

// フィット報告の5段階と、画面に出す言葉（docs/03 S-11、docs/05 1.6）
export const FIT_OPTIONS: { value: FitValue; label: string }[] = [
  { value: "too_small", label: "小さい" },
  { value: "slightly_small", label: "やや小さい" },
  { value: "just", label: "ちょうど" },
  { value: "slightly_large", label: "やや大きい" },
  { value: "too_large", label: "大きい" },
];

function fitLabel(value: FitValue) {
  return FIT_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

// 取引の流れ（上から順に進む）
const STEPS: { status: OrderStatus; label: string }[] = [
  { status: "purchased", label: "購入済み" },
  { status: "shipped", label: "発送済み" },
  { status: "delivered", label: "到着済み" },
];

function OrderPage() {
  const navigate = useNavigate();
  const { orderId } = useParams(); // /orders/900 なら "900"
  const id = Number(orderId);

  // A-42 の返事。まだ返事が来ていない間は null
  const [order, setOrder] = useState<OrderDetailResponse | null>(null);
  // 読み込みに失敗したときの説明
  const [loadError, setLoadError] = useState<string | null>(null);
  // ボタンを押した後の失敗の説明
  const [actionError, setActionError] = useState<string | null>(null);
  // ボタンを押して返事を待っている間は true（2回押しを防ぐ）
  const [busy, setBusy] = useState(false);

  // ログインしていない・会員登録が途中のときに送る先（docs/03 2.3）
  const handleAuthError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.code === "UNAUTHORIZED") {
        navigate("/login", { replace: true, state: { from: `/orders/${id}` } });
        return true;
      }
      if (err instanceof ApiError && err.code === "USER_NOT_REGISTERED") {
        navigate("/signup", { replace: true, state: { from: `/orders/${id}` } });
        return true;
      }
      return false;
    },
    [id, navigate]
  );

  // 開いたとき: ログインを確かめ、A-42 で取引を読む
  useEffect(() => {
    setOrder(null);
    setLoadError(null);
    setActionError(null);
    // /orders/abc のように数字でないときは、API を呼ばずに「見つからない」にする
    if (!Number.isInteger(id) || id <= 0) {
      setLoadError("この取引は見つかりませんでした");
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
        navigate("/login", { replace: true, state: { from: `/orders/${id}` } });
        return;
      }
      try {
        const data = await getOrder(id);
        if (active) setOrder(data);
      } catch (err) {
        if (!active || handleAuthError(err)) return;
        setLoadError(loadErrorMessage(err));
      }
    })();
    return () => {
      active = false;
    };
  }, [id, navigate, handleAuthError]);

  // 「発送した」「受け取った」「報告する」の共通の流れ
  // run が返した取引で画面を書き換える。状態がずれていたら（409）、最新の取引を読み直して出す
  async function runAction(run: () => Promise<OrderDetailResponse>) {
    setBusy(true);
    setActionError(null);
    try {
      setOrder(await run());
    } catch (err) {
      if (handleAuthError(err)) return;
      setActionError(actionErrorMessage(err));
      if (err instanceof ApiError && err.status === 409) {
        try {
          setOrder(await getOrder(id));
        } catch {
          // 読み直しに失敗しても、上のエラーの説明だけ出しておく
        }
      }
    } finally {
      setBusy(false);
    }
  }

  // 「発送した」「受け取った」を押したときの確認の小窓（docs/11 S11-06）
  // 前は window.confirm だった。動きは同じ: 「取り消せません」と出して、「はい」なら送る
  const [confirming, setConfirming] = useState<{ message: string; run: () => Promise<OrderDetailResponse> } | null>(null);

  function handleShip() {
    setConfirming({
      message: "発送したことを買い手に知らせます。よろしいですか？（取り消せません）",
      run: () => shipOrder(id),
    });
  }

  function handleDeliver() {
    setConfirming({
      message: "受け取ったことを売り手に知らせます。よろしいですか？（取り消せません）",
      run: () => deliverOrder(id),
    });
  }

  function handleConfirm() {
    if (confirming === null) return;
    const { run } = confirming;
    setConfirming(null);
    runAction(run);
  }

  function handleFitReport(length_fit: FitValue, width_fit: FitValue) {
    runAction(async () => {
      const report = await createFitReport(id, { length_fit, width_fit });
      // A-45 は報告の中身だけを返すので、今の取引に入れて画面を書き換える
      return { ...(order as OrderDetailResponse), fit_report: report };
    });
  }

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
  if (order === null) {
    return (
      <Page width="form">
        <Loading />
      </Page>
    );
  }

  const isBuyer = order.my_role === "buyer";

  return (
    <Page width="form">
      <div className="order-cards">
        {/* 1. 見出しと商品 */}
        <section className="panel order-card">
          <h1 className="h1 mb-0">取引画面</h1>
          <p className="note">
            あなたは<strong>{isBuyer ? "買い手" : "売り手"}</strong>です（取引番号 {order.order_id}）
          </p>
          <div className="order-item">
            {order.thumbnail_url !== null ? (
              <img src={order.thumbnail_url} alt="商品の写真" className="photo photo-cover order-thumb" />
            ) : (
              <NoPhoto label="写真なし" className="order-thumb" />
            )}
            <div className="order-item-body">
              <p className="note">{order.brand_name}</p>
              <p className="order-item-name">
                {/* 出品詳細（S-04）。売れた後も中身を見られる（docs/05 A-23） */}
                <Link to={`/listings/${order.listing_id}`} className="link">
                  {order.model_name}
                </Link>
              </p>
              <p className="note">
                サイズ {order.size_label} ／ 状態 {order.condition_rank}
              </p>
              <p className="order-item-price num">¥{order.price.toLocaleString()}</p>
            </div>
          </div>
        </section>

        {/* 2. 取引の流れ */}
        <section className="panel order-card">
          <h2 className="h2 mt-0">取引の状態</h2>
          <Steps order={order} />
        </section>

        {/* 3. あなたがすること */}
        <section className="panel order-card">
          <h2 className="h2 mt-0">あなたがすること</h2>
          {actionError !== null && (
            <p role="alert" className="error-box">
              {actionError}
            </p>
          )}
          <ActionArea order={order} busy={busy} onShip={handleShip} onDeliver={handleDeliver} />
        </section>

        {/* 4. フィット報告（到着済みの後、買い手だけ） */}
        {order.status === "delivered" && isBuyer && (
          <section className="panel order-card">
            {order.fit_report !== null ? (
              <FitReportResult lengthFit={order.fit_report.length_fit} widthFit={order.fit_report.width_fit} />
            ) : (
              <FitReportForm busy={busy} onSubmit={handleFitReport} />
            )}
          </section>
        )}
      </div>

      {/* 確認の小窓 */}
      {confirming !== null && (
        <div className="modal-overlay" onClick={() => setConfirming(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-confirm-message"
            className="modal"
            onClick={(e) => e.stopPropagation()} // 小窓の中を押しても閉じない
          >
            <p id="order-confirm-message" className="text">
              {confirming.message}
            </p>
            <div className="order-confirm-actions">
              <button type="button" className="btn btn-plain" onClick={() => setConfirming(null)}>
                キャンセル
              </button>
              <button type="button" className="btn btn-primary" onClick={handleConfirm} autoFocus>
                はい
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

// 取引の流れ（購入済み → 発送済み → 到着済み）。済んだところは日時を出す
function Steps({ order }: { order: OrderDetailResponse }) {
  const current = STEPS.findIndex((s) => s.status === order.status);
  const times: Record<OrderStatus, string | null> = {
    purchased: order.purchased_at,
    shipped: order.shipped_at,
    delivered: order.delivered_at,
  };
  return (
    <ol className="order-steps">
      {STEPS.map((step, i) => {
        const done = i <= current;
        const time = times[step.status];
        return (
          <li
            key={step.status}
            aria-current={i === current ? "step" : undefined}
            className={done ? "order-step is-done" : "order-step"}
          >
            <span className="order-step-dot" aria-hidden="true" />
            <div className="order-step-text">
              <div className="order-step-label">{step.label}</div>
              <div className="order-step-time num">{time !== null ? formatDateTime(time) : "—"}</div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// 役割と状態ごとのボタン・案内（ファイルの先頭の表のとおり）。フィット報告は別のカード
function ActionArea({
  order,
  busy,
  onShip,
  onDeliver,
}: {
  order: OrderDetailResponse;
  busy: boolean;
  onShip: () => void;
  onDeliver: () => void;
}) {
  const isBuyer = order.my_role === "buyer";

  if (order.status === "purchased") {
    return isBuyer ? (
      <Notice>売り手の発送を待っています</Notice>
    ) : (
      <div>
        <p className="text">商品を発送したら、ボタンを押して買い手に知らせてください。</p>
        <button type="button" onClick={onShip} disabled={busy} className="btn btn-primary order-action-button">
          {busy ? "送信中…" : "発送した"}
        </button>
      </div>
    );
  }

  if (order.status === "shipped") {
    return isBuyer ? (
      <div>
        <p className="text">商品が届いたら、ボタンを押して売り手に知らせてください。</p>
        <button type="button" onClick={onDeliver} disabled={busy} className="btn btn-primary order-action-button">
          {busy ? "送信中…" : "受け取った"}
        </button>
      </div>
    ) : (
      <Notice>買い手の受け取りを待っています</Notice>
    );
  }

  // 到着済み: 取引は終わり
  return <Notice>取引が完了しました</Notice>;
}

// フィット報告の入力（長さ・幅をそれぞれ5段階から選ぶ）。送らずに画面を閉じれば、スキップしたことになる
function FitReportForm({ busy, onSubmit }: { busy: boolean; onSubmit: (length: FitValue, width: FitValue) => void }) {
  const [lengthFit, setLengthFit] = useState<FitValue | null>(null);
  const [widthFit, setWidthFit] = useState<FitValue | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (lengthFit !== null && widthFit !== null) onSubmit(lengthFit, widthFit);
      }}
    >
      <div className="notice notice-good">
        <p>フィット報告をお願いします</p>
        <p className="notice-sub">
          履いてみたサイズ感を教えてください。ほかの人のサイズ選びに役立ちます。報告は1回だけで、あとから変えられません。今でなくても、この画面からいつでも報告できます。
        </p>
      </div>
      <div className="order-fit-groups">
        <FitChoice name="length_fit" legend="長さ" value={lengthFit} onChange={setLengthFit} />
        <FitChoice name="width_fit" legend="幅" value={widthFit} onChange={setWidthFit} />
      </div>
      <button
        type="submit"
        disabled={busy || lengthFit === null || widthFit === null}
        className="btn btn-primary order-fit-submit"
      >
        {busy ? "送信中…" : "報告する"}
      </button>
    </form>
  );
}

// 5段階の選択（ラジオボタン）
function FitChoice({
  name,
  legend,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  value: FitValue | null;
  onChange: (v: FitValue) => void;
}) {
  return (
    <fieldset className="form-fieldset">
      <legend className="field-label">{legend}</legend>
      <div className="order-fit-options">
        {FIT_OPTIONS.map((o) => (
          <label key={o.value} className="choice choice-button">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// 報告した内容（変更はできない）
function FitReportResult({ lengthFit, widthFit }: { lengthFit: FitValue; widthFit: FitValue }) {
  return (
    <div className="notice notice-good">
      <p>フィット報告ありがとうございました</p>
      <p className="notice-sub order-fit-result">
        長さ: <strong>{fitLabel(lengthFit)}</strong> ／ 幅: <strong>{fitLabel(widthFit)}</strong>
      </p>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="notice notice-closed">{children}</p>;
}

// 開いたときの失敗の説明
function loadErrorMessage(err: unknown) {
  if (err instanceof ApiError) {
    if (err.code === "NOT_FOUND") return "この取引は見つかりませんでした";
    if (err.code === "FORBIDDEN") return "この取引は見られません（自分の取引だけ見られます）";
    return `取引を読み込めませんでした（${err.message}）`;
  }
  return "取引を読み込めませんでした（予期しないエラー）";
}

// ボタンを押した後の失敗の説明
function actionErrorMessage(err: unknown) {
  if (err instanceof ApiError) {
    if (err.code === "INVALID_ORDER_STATUS") return "取引の状態が変わっていました。最新の状態を表示しています";
    if (err.code === "FIT_REPORT_ALREADY_EXISTS") return "フィット報告はすでに送られています";
    if (err.code === "FORBIDDEN") return "この操作はできません";
    return `送信できませんでした（${err.message}）`;
  }
  return "送信できませんでした（予期しないエラー）";
}

// "2026-12-02T09:30:00Z" → 日本時間の「2026/12/2 18:30」
function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default OrderPage;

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

  function handleShip() {
    if (!window.confirm("発送したことを買い手に知らせます。よろしいですか？（取り消せません）")) return;
    runAction(() => shipOrder(id));
  }

  function handleDeliver() {
    if (!window.confirm("受け取ったことを売り手に知らせます。よろしいですか？（取り消せません）")) return;
    runAction(() => deliverOrder(id));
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
      <div style={pageStyle}>
        <p role="alert">{loadError}</p>
        <Link to="/mypage">マイページへ戻る</Link>
      </div>
    );
  }
  if (order === null) {
    return (
      <div style={pageStyle}>
        <p>読み込み中…</p>
      </div>
    );
  }

  return (
    <div style={pageStyle}>
      <h1 style={{ marginBottom: "4px" }}>取引画面</h1>
      <p style={{ margin: 0, color: "#666" }}>
        あなたは<strong>{order.my_role === "buyer" ? "買い手" : "売り手"}</strong>です（取引番号 {order.order_id}）
      </p>

      {/* 商品 */}
      <section style={{ display: "flex", gap: "16px", alignItems: "flex-start", margin: "16px 0" }}>
        {order.thumbnail_url !== null ? (
          <img src={order.thumbnail_url} alt="商品の写真" style={thumbStyle} />
        ) : (
          <div style={{ ...thumbStyle, background: "#eee", display: "flex", alignItems: "center", justifyContent: "center", color: "#888" }}>写真なし</div>
        )}
        <div>
          <p style={{ margin: 0, color: "#666" }}>{order.brand_name}</p>
          <p style={{ margin: "4px 0", fontWeight: "bold", fontSize: "1.2em" }}>
            {/* 出品詳細（S-04）。売れた後も中身を見られる（docs/05 A-23） */}
            <Link to={`/listings/${order.listing_id}`}>{order.model_name}</Link>
          </p>
          <p style={{ margin: 0 }}>
            サイズ {order.size_label} ／ 状態 {order.condition_rank}
          </p>
          <p style={{ margin: "4px 0", fontSize: "1.3em", fontWeight: "bold" }}>¥{order.price.toLocaleString()}</p>
        </div>
      </section>

      {/* 取引の流れ */}
      <section>
        <h2>取引の状態</h2>
        <Steps order={order} />
      </section>

      {/* あなたがすること */}
      <section>
        <h2>あなたがすること</h2>
        {actionError !== null && (
          <p role="alert" style={errorStyle}>
            {actionError}
          </p>
        )}
        <ActionArea order={order} busy={busy} onShip={handleShip} onDeliver={handleDeliver} onFitReport={handleFitReport} />
      </section>
    </div>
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
    <ol style={{ listStyle: "none", padding: 0, display: "flex", gap: "8px" }}>
      {STEPS.map((step, i) => {
        const done = i <= current;
        const time = times[step.status];
        return (
          <li
            key={step.status}
            aria-current={i === current ? "step" : undefined}
            style={{
              flex: 1,
              padding: "8px",
              borderRadius: "8px",
              textAlign: "center",
              background: done ? "#e8f5e9" : "#f5f5f5",
              border: `2px solid ${i === current ? "#4caf50" : "transparent"}`,
              color: done ? "#222" : "#999",
            }}
          >
            <div style={{ fontWeight: "bold" }}>{step.label}</div>
            <div style={{ fontSize: "0.8em" }}>{time !== null ? formatDateTime(time) : "—"}</div>
          </li>
        );
      })}
    </ol>
  );
}

// 役割と状態ごとのボタン・案内（ファイルの先頭の表のとおり）
function ActionArea({
  order,
  busy,
  onShip,
  onDeliver,
  onFitReport,
}: {
  order: OrderDetailResponse;
  busy: boolean;
  onShip: () => void;
  onDeliver: () => void;
  onFitReport: (length: FitValue, width: FitValue) => void;
}) {
  const isBuyer = order.my_role === "buyer";

  if (order.status === "purchased") {
    return isBuyer ? (
      <Notice>売り手の発送を待っています</Notice>
    ) : (
      <div>
        <p>商品を発送したら、ボタンを押して買い手に知らせてください。</p>
        <button type="button" onClick={onShip} disabled={busy} style={buttonStyle}>
          {busy ? "送信中…" : "発送した"}
        </button>
      </div>
    );
  }

  if (order.status === "shipped") {
    return isBuyer ? (
      <div>
        <p>商品が届いたら、ボタンを押して売り手に知らせてください。</p>
        <button type="button" onClick={onDeliver} disabled={busy} style={buttonStyle}>
          {busy ? "送信中…" : "受け取った"}
        </button>
      </div>
    ) : (
      <Notice>買い手の受け取りを待っています</Notice>
    );
  }

  // 到着済み: 取引は終わり。買い手にはフィット報告を出す
  return (
    <div>
      <Notice>取引が完了しました</Notice>
      {isBuyer &&
        (order.fit_report !== null ? (
          <FitReportResult lengthFit={order.fit_report.length_fit} widthFit={order.fit_report.width_fit} />
        ) : (
          <FitReportForm busy={busy} onSubmit={onFitReport} />
        ))}
    </div>
  );
}

// フィット報告の入力（長さ・幅をそれぞれ5段階から選ぶ）。送らずに画面を閉じれば、スキップしたことになる
function FitReportForm({ busy, onSubmit }: { busy: boolean; onSubmit: (length: FitValue, width: FitValue) => void }) {
  const [lengthFit, setLengthFit] = useState<FitValue | null>(null);
  const [widthFit, setWidthFit] = useState<FitValue | null>(null);

  return (
    <form
      style={fitBoxStyle}
      onSubmit={(e) => {
        e.preventDefault();
        if (lengthFit !== null && widthFit !== null) onSubmit(lengthFit, widthFit);
      }}
    >
      <p style={{ margin: "0 0 4px", fontWeight: "bold" }}>フィット報告をお願いします</p>
      <p style={{ margin: "0 0 12px", fontSize: "0.9em", color: "#555" }}>
        履いてみたサイズ感を教えてください。ほかの人のサイズ選びに役立ちます。報告は1回だけで、あとから変えられません。今でなくても、この画面からいつでも報告できます。
      </p>
      <FitChoice name="length_fit" legend="長さ" value={lengthFit} onChange={setLengthFit} />
      <FitChoice name="width_fit" legend="幅" value={widthFit} onChange={setWidthFit} />
      <button type="submit" disabled={busy || lengthFit === null || widthFit === null} style={buttonStyle}>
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
    <fieldset style={{ border: "none", padding: 0, margin: "0 0 12px" }}>
      <legend style={{ fontWeight: "bold", marginBottom: "4px" }}>{legend}</legend>
      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
        {FIT_OPTIONS.map((o) => (
          <label key={o.value} style={{ cursor: "pointer" }}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} /> {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// 報告した内容（変更はできない）
function FitReportResult({ lengthFit, widthFit }: { lengthFit: FitValue; widthFit: FitValue }) {
  return (
    <div style={fitBoxStyle}>
      <p style={{ margin: "0 0 8px", fontWeight: "bold" }}>フィット報告ありがとうございました</p>
      <p style={{ margin: 0 }}>
        長さ: <strong>{fitLabel(lengthFit)}</strong> ／ 幅: <strong>{fitLabel(widthFit)}</strong>
      </p>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <p style={noticeStyle}>{children}</p>;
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

// 見た目（*.css は front 共通の担当なので、このページだけの見た目はここに書く）
const pageStyle = { maxWidth: "800px", margin: "0 auto", padding: "16px", textAlign: "left" as const };
const thumbStyle = { width: 120, height: 120, objectFit: "cover" as const, borderRadius: "8px", flexShrink: 0 };
const buttonStyle = { padding: "12px 32px", background: "#e53935", color: "#fff", border: "none", borderRadius: "8px", fontWeight: "bold" as const, cursor: "pointer" };
const noticeStyle = { display: "inline-block", background: "#eee", color: "#555", padding: "12px 24px", borderRadius: "8px", fontWeight: "bold" as const, margin: "0 0 12px" };
const fitBoxStyle = { border: "2px solid #ff9800", background: "#fff8e1", borderRadius: "8px", padding: "16px", margin: "8px 0" };
const errorStyle = { color: "#c62828", background: "#ffebee", padding: "8px 12px", borderRadius: "8px" };

export default OrderPage;

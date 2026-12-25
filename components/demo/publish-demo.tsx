"use client";

import {
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type Dispatch,
} from "react";
import { useInView, useReducedMotion } from "./hooks";
import { PLATFORM_ORDER, PLATFORMS, PlatformIcon, type Platform } from "./platforms";
import {
  COPY,
  POST_CHARS,
  RETRY_WORK,
  buttonLabel,
  footerLine,
  initialState,
  isBusy,
  layoutWires,
  nodeLabel,
  planRun,
  publishReducer,
  selectedPlatforms,
  toastText,
  typedCount,
  type Box,
  type PublishAction,
  type Status,
  type Toast,
  type WireLayout,
} from "./publish-logic";
import styles from "./publish.module.css";

const NUMBER = new Intl.NumberFormat("en-US");
const TOTAL = POST_CHARS.length;
const FULL_TEXT = POST_CHARS.join("");
/** The pause between the text finishing and the one automatic press. */
const AUTO_DELAY = 650;
const AUTO_DELAY_REDUCED = 900;
const TOAST_MS = 4500;
const TOAST_LEAVE_MS = 260;

/** The thumbnail's snake plant: four leaves, by offset from centre, height and lean. */
const LEAVES = [
  { x: "-17%", h: "40%", r: "-17deg" },
  { x: "-6%", h: "55%", r: "-5deg" },
  { x: "6%", h: "49%", r: "7deg" },
  { x: "17%", h: "35%", r: "19deg" },
] as const;

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
const vars = (values: Record<string, string | number>) => values as CSSProperties;

function noSubscribe() {
  return () => {};
}
/** False on the server and while hydrating, true after: hides the scroll-in start state from no-JS visitors. */
function useHydrated() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

/** An element's layout box relative to `stage`, ignoring transforms (entrance animations move nodes). */
function boxIn(element: HTMLElement, stage: HTMLElement): Box {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = element;
  while (node && node !== stage) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
  }
  return { x, y, w: element.offsetWidth, h: element.offsetHeight };
}

type GlyphName = "check" | "alert" | "clock" | "ready" | "close" | "retry" | "send" | "tick";

function Glyph({ name, size = 14 }: { name: GlyphName; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "tick" ? 3.6 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "check" && (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M8 12.4l2.8 2.8 5.4-5.7" />
        </>
      )}
      {name === "alert" && (
        <>
          <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </>
      )}
      {name === "clock" && (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 7v5l3 2" />
        </>
      )}
      {name === "ready" && <circle cx="12" cy="12" r="9" strokeDasharray="3 3.2" />}
      {name === "close" && <path d="M6 6l12 12M18 6L6 18" />}
      {name === "retry" && (
        <>
          <path d="M23 4v6h-6" />
          <path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10" />
        </>
      )}
      {name === "send" && (
        <>
          <path d="M22 2L11 13" />
          <path d="M22 2l-7 20-4-9-9-4z" />
        </>
      )}
      {name === "tick" && <path d="M5 12.5l4.5 4.5L19 7.5" />}
    </svg>
  );
}

function Spinner({ size = 13 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={styles.spinner}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="9" opacity="0.25" />
      <path d="M12 3a9 9 0 0 1 9 9" />
    </svg>
  );
}

function StatusGlyph({ status }: { status: Status }) {
  if (status === "publishing") return <Spinner />;
  const name: GlyphName =
    status === "published" ? "check" : status === "failed" ? "alert" : status === "queued" ? "clock" : "ready";
  return <Glyph name={name} size={13} />;
}

function ToastItem({
  toast,
  slot,
  paused,
  dispatch,
  onDismiss,
  onHover,
  onFocusChange,
}: {
  toast: Toast;
  slot: number;
  paused: boolean;
  dispatch: Dispatch<PublishAction>;
  onDismiss: (id: number, keyboard: boolean) => void;
  onHover: (id: number | null) => void;
  onFocusChange: (id: number | null) => void;
}) {
  const { id, leaving } = toast;
  useEffect(() => {
    if (leaving || paused) return;
    const timer = window.setTimeout(() => dispatch({ type: "toast-leave", id }), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [id, leaving, paused, dispatch]);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => dispatch({ type: "toast-remove", id }), TOAST_LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [id, leaving, dispatch]);

  const text = toastText(toast.platform, toast.status);
  return (
    <li className={styles.toast} data-leaving={leaving || undefined} style={vars({ "--slot": slot })}>
      <div
        className={styles.toastCard}
        data-status={toast.status}
        onMouseEnter={() => onHover(id)}
        onMouseLeave={() => onHover(null)}
      >
        <span className={styles.toastIcon} aria-hidden="true">
          <PlatformIcon platform={toast.platform} size={22} />
          <span className={styles.toastBadge}>
            <Glyph name={toast.status === "failed" ? "alert" : "check"} size={11} />
          </span>
        </span>
        <p className={styles.toastText}>{text}</p>
        <button
          type="button"
          className={styles.dismiss}
          aria-label={`Dismiss: ${text}`}
          onClick={(event) => onDismiss(id, event.detail === 0)}
          onFocus={() => onFocusChange(id)}
          onBlur={() => onFocusChange(null)}
        >
          <Glyph name="close" size={12} />
        </button>
      </div>
    </li>
  );
}

/**
 * "Write once, publish everywhere": a composer types a sample post as it scrolls into view, then
 * fans it out to every selected account. Each account reports back on its own, X fails its first
 * attempt and can be retried, and each result raises a notification.
 */
export function PublishDemo() {
  const [rootRef, inView] = useInView<HTMLDivElement>({ threshold: 0.4 });
  const reduced = useReducedMotion();
  const hydrated = useHydrated();
  const [state, dispatch] = useReducer(publishReducer, PLATFORM_ORDER, initialState);
  const [typed, setTyped] = useState(0);
  const [layout, setLayout] = useState<WireLayout | null>(null);
  const [hovered, setHovered] = useState<Platform | null>(null);
  const [hoverToast, setHoverToast] = useState<number | null>(null);
  const [focusToast, setFocusToast] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const publishRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  // "static" for the server render and no-JS visitors; "wait" until the demo scrolls into view.
  const phase = !hydrated ? "static" : inView ? "live" : "wait";
  const shown = phase === "static" || reduced || state.runs > 0 ? TOTAL : typed;
  const caret = phase !== "static" && !reduced && shown < TOTAL;
  const nodes = selectedPlatforms(state);
  const nodeKey = nodes.join(",");
  const busy = isBusy(state);
  const empty = nodes.length === 0;

  // Type the post once in view, then press Publish once. Reduced motion skips the typing.
  useEffect(() => {
    if (!inView) return;
    let frame = 0;
    let timer = 0;
    if (reduced) {
      timer = window.setTimeout(() => dispatch({ type: "publish", auto: true }), AUTO_DELAY_REDUCED);
    } else {
      let start = -1;
      const tick = (now: number) => {
        if (start < 0) start = now;
        const count = typedCount(now - start);
        setTyped(count);
        if (count < TOTAL) frame = window.requestAnimationFrame(tick);
        else timer = window.setTimeout(() => dispatch({ type: "publish", auto: true }), AUTO_DELAY);
      };
      frame = window.requestAnimationFrame(tick);
    }
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [inView, reduced]);

  // Play a run's status changes; a new run (or unmounting) cancels what's left of the old one.
  useEffect(() => {
    const run = state.run;
    if (!run) return;
    const timers = planRun(run.targets).map((step) =>
      window.setTimeout(
        () => dispatch({ type: "status", runId: run.id, platform: step.platform, status: step.status }),
        step.at,
      ),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [state.run]);

  useEffect(() => {
    const retry = state.retry;
    if (!retry) return;
    const timer = window.setTimeout(() => dispatch({ type: "retried", retryId: retry.id }), RETRY_WORK);
    return () => window.clearTimeout(timer);
  }, [state.retry]);

  // Measure the composer and the nodes to draw the connectors; again whenever any of them resizes.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const platforms = nodeKey ? (nodeKey.split(",") as Platform[]) : [];
    const measure = () => {
      const composer = stage.querySelector<HTMLElement>("[data-composer]");
      if (!composer) return;
      const boxes = platforms.flatMap((platform) => {
        const element = stage.querySelector<HTMLElement>(`[data-node="${platform}"]`);
        return element ? [{ platform, box: boxIn(element, stage) }] : [];
      });
      const next = layoutWires(boxIn(composer, stage), boxes);
      setLayout((current) => (current?.key === next.key ? current : next));
    };
    if (typeof ResizeObserver === "undefined") {
      const timer = window.setTimeout(measure, 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    stage.querySelectorAll("[data-composer], [data-node]").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [nodeKey]);

  const publish = () => {
    if (busy || empty) return;
    dispatch({ type: "publish" });
  };
  const toggle = (platform: Platform) => {
    if (!busy) dispatch({ type: "toggle", platform });
  };
  const retry = (platform: Platform) => {
    dispatch({ type: "retry", platform });
    // The Retry button goes away; keep the focus on its account.
    stageRef.current?.querySelector<HTMLElement>(`[data-node="${platform}"]`)?.focus();
  };
  const dismiss = (toastId: number, keyboard: boolean) => {
    dispatch({ type: "toast-leave", id: toastId });
    if (keyboard) publishRef.current?.focus();
  };
  const hover = (platform: Platform | null) => () => setHovered(platform);

  const toasts = [...state.toasts].reverse(); // newest on top
  const paused = state.toasts.some((toast) => !toast.leaving && (toast.id === hoverToast || toast.id === focusToast));
  const attemptsSoFar = PLATFORM_ORDER.reduce((sum, platform) => sum + state.attempts[platform], 0);
  const publishState = empty ? "empty" : busy ? "busy" : "ready";

  return (
    <div ref={rootRef} className={styles.root} data-phase={phase}>
      <div ref={stageRef} className={styles.stage}>
        <div className={styles.composer} data-composer="">
          {state.run && !reduced && <span key={state.run.id} className={styles.sweep} aria-hidden="true" />}

          <div className={styles.head}>
            <span className={styles.avatar} aria-hidden="true">
              LL
            </span>
            <div>
              <p className={styles.brand}>Lumen &amp; Leaf</p>
              <p className={styles.meta}>
                New post · {nodes.length} {nodes.length === 1 ? "account" : "accounts"}
              </p>
            </div>
          </div>

          <div className={styles.field}>
            <p className={styles.text}>
              <span className={styles.srOnly}>{FULL_TEXT}</span>
              <span aria-hidden="true">
                {POST_CHARS.slice(0, shown).join("")}
                {caret && <span className={styles.caret} />}
                <span className={styles.rest}>{POST_CHARS.slice(shown).join("")}</span>
              </span>
            </p>
            <div className={styles.media}>
              <div className={styles.thumb} role="img" aria-label="Attached video, 58 seconds: repotting a snake plant">
                {LEAVES.map((leaf, index) => (
                  <span
                    key={leaf.x}
                    className={styles.leaf}
                    style={vars({ "--x": leaf.x, "--h": leaf.h, "--r": leaf.r, "--n": index })}
                  />
                ))}
                <span className={styles.rim} />
                <span className={styles.pot} />
                <span className={styles.play} />
              </div>
              <span className={styles.duration} aria-hidden="true">
                Video · 0:58
              </span>
            </div>
          </div>

          <ul className={styles.counts} aria-label="Characters used">
            {PLATFORM_ORDER.map((platform) => {
              const { limit } = COPY[platform];
              return (
                <li key={platform} className={styles.count}>
                  <PlatformIcon platform={platform} size={14} />
                  <span>
                    <span className={styles.srOnly}>{PLATFORMS[platform].name}: </span>
                    <span className={styles.countNow}>{shown}</span> / {NUMBER.format(limit)}
                  </span>
                  <span className={styles.meter} aria-hidden="true">
                    <span style={{ transform: `scaleX(${Math.min(1, shown / limit)})` }} />
                  </span>
                </li>
              );
            })}
          </ul>

          <div className={styles.targets}>
            <p id={`${id}-to`} className={styles.label}>
              Publish to
            </p>
            <div className={styles.tiles} role="group" aria-labelledby={`${id}-to`}>
              {PLATFORM_ORDER.map((platform) => (
                <button
                  key={platform}
                  type="button"
                  className={cx(styles.tile, hovered === platform && styles.hot)}
                  aria-pressed={state.selected[platform]}
                  aria-disabled={busy || undefined}
                  onClick={() => toggle(platform)}
                  onMouseEnter={hover(platform)}
                  onMouseLeave={hover(null)}
                  onFocus={hover(platform)}
                  onBlur={hover(null)}
                >
                  <span className={styles.tileIcon}>
                    <PlatformIcon platform={platform} size={18} />
                    <span className={styles.tick} aria-hidden="true">
                      <Glyph name="tick" size={8} />
                    </span>
                  </span>
                  <span className={styles.tileName}>{PLATFORMS[platform].name}</span>
                  <span className={styles.pill}>{COPY[platform].format}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.footer}>
            <p id={`${id}-hint`} className={styles.summary} data-tone={empty ? "warn" : undefined}>
              {footerLine(state)}
            </p>
            <button
              ref={publishRef}
              type="button"
              className={cx(styles.publish, state.run?.auto && !reduced && styles.autoPress)}
              data-state={publishState}
              aria-disabled={busy || empty || undefined}
              aria-describedby={`${id}-hint`}
              onClick={publish}
            >
              {busy ? <Spinner size={14} /> : <Glyph name="send" size={14} />}
              {buttonLabel(state)}
            </button>
          </div>
        </div>

        <ul className={styles.nodes} aria-label="Where the post goes">
          {empty ? (
            <li className={styles.empty}>No accounts selected</li>
          ) : (
            nodes.map((platform) => {
              const status = state.statuses[platform];
              return (
                <li
                  key={platform}
                  className={cx(styles.node, hovered === platform && styles.hot)}
                  data-node={platform}
                  data-status={status}
                  tabIndex={-1}
                  style={vars({ "--i": PLATFORM_ORDER.indexOf(platform) })}
                  onMouseEnter={hover(platform)}
                  onMouseLeave={hover(null)}
                >
                  <div className={styles.nodeHead}>
                    <PlatformIcon platform={platform} size={22} />
                    <span className={styles.account}>
                      <span className={styles.srOnly}>{PLATFORMS[platform].name}, </span>
                      {PLATFORMS[platform].account}
                    </span>
                    <span className={styles.pill}>{COPY[platform].format}</span>
                  </div>
                  <div className={styles.nodeFoot}>
                    <span key={status} className={styles.status} data-status={status}>
                      <StatusGlyph status={status} />
                      {nodeLabel(platform, status)}
                    </span>
                    {status === "failed" && (
                      <button
                        type="button"
                        className={styles.retry}
                        aria-label={`Retry ${PLATFORMS[platform].name}`}
                        onClick={() => retry(platform)}
                      >
                        <Glyph name="retry" size={11} />
                        Retry
                      </button>
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>

        {layout && layout.wires.length > 0 && (
          <svg className={styles.wires} aria-hidden="true" focusable="false">
            {layout.wires.map((wire) => {
              const { platform } = wire;
              const status = state.statuses[platform];
              const settled = status === "published" || status === "failed";
              return (
                <g
                  key={platform}
                  className={cx(styles.wire, hovered === platform && styles.hot)}
                  data-status={status}
                  style={vars({ "--i": PLATFORM_ORDER.indexOf(platform), "--d": `${state.delays[platform]}ms` })}
                >
                  <path className={styles.wireHalo} d={wire.d} />
                  <path className={styles.wireBase} d={wire.d} pathLength={1} />
                  {status !== "ready" && (
                    // A new run or a retry remounts these, which replays the draw and the pulse.
                    <g key={`${state.run?.id ?? 0}-${state.attempts[platform]}`}>
                      <path className={styles.wireFlow} d={wire.d} pathLength={1} />
                      {settled && <path className={styles.wireResult} d={wire.d} pathLength={1} />}
                      {!reduced && <path className={styles.pulseGlow} d={wire.d} pathLength={1} />}
                      {!reduced && <path className={styles.pulse} d={wire.d} pathLength={1} />}
                    </g>
                  )}
                  <circle className={styles.port} cx={wire.end.x} cy={wire.end.y} r={3} />
                </g>
              );
            })}
            <circle className={styles.hub} cx={layout.hub.x} cy={layout.hub.y} r={4} />
            {state.run && !reduced && (
              <circle
                key={`${state.run.id}-${attemptsSoFar}`}
                className={styles.hubRing}
                cx={layout.hub.x}
                cy={layout.hub.y}
                r={4}
              />
            )}
          </svg>
        )}
      </div>

      <ol className={styles.toasts} aria-label="Notifications">
        {toasts.map((toast, slot) => (
          <ToastItem
            key={toast.id}
            toast={toast}
            slot={slot}
            paused={paused}
            dispatch={dispatch}
            onDismiss={dismiss}
            onHover={setHoverToast}
            onFocusChange={setFocusToast}
          />
        ))}
      </ol>

      <div className={styles.srOnly} aria-live="polite">
        {state.notes.map((note) => (
          <p key={note.id}>{note.text}</p>
        ))}
      </div>
    </div>
  );
}

"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  END_MESSAGE,
  LIVE_POST_ID,
  LIVE_STEP,
  LOCKED_MESSAGE,
  MAX_NEW_DRAFTS,
  PAST_MESSAGE,
  PUBLISHING_MESSAGE,
  RANGE_LABEL,
  SAMPLE_POSTS,
  STATUS_LABEL,
  TIMELINE_DELAYS,
  TODAY,
  WEEKDAYS,
  accountStatus,
  canMove,
  dateOf,
  dayLabel,
  dayLongLabel,
  describePost,
  displayStatus,
  dropOutcome,
  isPast,
  moveMessage,
  movePost,
  newDraft,
  placePopover,
  postsByDay,
  staggerOrder,
  statusCounts,
  statusLine,
  stepTarget,
  type Post,
  type Status,
} from "./calendar-logic";
import styles from "./calendar.module.css";
import { useInView, useReducedMotion, useTimeline } from "./hooks";
import { PLATFORMS, PLATFORM_ORDER, PlatformIcon, type Platform } from "./platforms";

/*
 * Stop 01 of the interactive demo (/demo): a content calendar with sample data.
 * Posts drop in as it scrolls into view, then today's first post goes out on its own.
 * Scheduled posts and drafts move by pointer drag (pointer events, not HTML drag and drop) or by
 * keyboard (Enter, arrows, Enter); published posts stay put. Rules and data: ./calendar-logic.ts.
 */

const DRAG_THRESHOLD = 4;
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const SHAKE: Keyframe[] = [
  { transform: "translateX(0)" },
  { transform: "translateX(-5px)" },
  { transform: "translateX(4px)" },
  { transform: "translateX(-3px)" },
  { transform: "translateX(2px)" },
  { transform: "translateX(0)" },
];
const nameOf = (platform: Platform) => PLATFORMS[platform].name;

type Tone = "good" | "info" | "warn";
interface Toast {
  key: number;
  text: string;
  tone: Tone;
}
interface PopoverState {
  id: string;
  via: "hover" | "focus" | "tap";
  left: number;
  top: number;
  width: number;
  place: "above" | "below";
  caret: number;
}
interface Held {
  id: string;
  target: number;
}
interface Press {
  id: string;
  pointerId: number;
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  offX: number;
  offY: number;
  movable: boolean;
  mouse: boolean;
  phase: "pressed" | "dragging" | "refused";
}

export function CalendarDemo() {
  const uid = useId();
  const [rootRef, inView] = useInView<HTMLDivElement>({ threshold: 0.3 });
  const reduced = useReducedMotion();
  const [replays, setReplays] = useState(0);
  const run = inView ? replays + 1 : 0;
  const step = useTimeline(TIMELINE_DELAYS, run, reduced);

  const [posts, setPosts] = useState<readonly Post[]>(SAMPLE_POSTS);
  const [added, setAdded] = useState(0);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [drag, setDrag] = useState<{ id: string; target: number | null; width: number } | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [toasts, setToasts] = useState<readonly Toast[]>([]);
  const [liveToastDone, setLiveToastDone] = useState(0);
  const [announcement, setAnnouncement] = useState({ text: "", n: 0 });

  const scrollerRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<Press | null>(null);
  const heldRef = useRef<Held | null>(null);
  const targetRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const pointerTypeRef = useRef("mouse");
  const flipRef = useRef<{ id: string; left: number; top: number } | null>(null);
  const focusRef = useRef<string | null>(null);
  const toastKeyRef = useRef(0);

  // After a move or an added draft: put focus back on the chip, then glide it in from where it was.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const focusId = focusRef.current;
    const flip = flipRef.current;
    if (!root || (!focusId && !flip)) return;
    focusRef.current = null;
    flipRef.current = null;
    if (focusId) root.querySelector<HTMLElement>(`[data-chip="${focusId}"]`)?.focus({ preventScroll: true });
    if (flip && !reduced) {
      const chip = root.querySelector<HTMLElement>(`[data-chip="${flip.id}"]`);
      if (chip && typeof chip.animate === "function") {
        const box = chip.getBoundingClientRect();
        chip.animate(
          [
            { transform: `translate(${flip.left - box.left}px, ${flip.top - box.top}px) scale(1.03)` },
            { transform: "none" },
          ],
          { duration: 380, easing: EASE },
        );
      }
    }
  });

  // A popover opened by a tap closes on the next tap anywhere else.
  const tapOpen = popover?.via === "tap";
  useEffect(() => {
    if (!tapOpen) return;
    function onDown(event: globalThis.PointerEvent) {
      if (event.target instanceof Element && event.target.closest("[data-chip]")) return;
      setPopover(null);
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [tapOpen]);

  function setHeldBoth(next: Held | null) {
    heldRef.current = next;
    setHeld(next);
  }

  function say(text: string) {
    setAnnouncement((current) => ({ text, n: current.n + 1 }));
  }

  function notify(text: string, tone: Tone) {
    toastKeyRef.current += 1;
    const toast = { key: toastKeyRef.current, text, tone };
    setToasts((list) => [...list.slice(-2), toast]);
    say(text);
  }

  function dismissToast(key: number) {
    setToasts((list) => list.filter((toast) => toast.key !== key));
  }

  function openPopover(id: string, via: PopoverState["via"], chip: HTMLElement) {
    const root = rootRef.current;
    if (!root) return;
    setPopover({ id, via, ...placePopover(root.getBoundingClientRect(), chip.getBoundingClientRect()) });
  }

  function shake(element: HTMLElement, delay = 0) {
    if (reduced || typeof element.animate !== "function") return;
    element.animate(SHAKE, { duration: 380, delay, easing: "ease-in-out" });
  }

  /** Glide a chip back from where the ghost was let go. */
  function springBack(element: HTMLElement, from: { left: number; top: number }, thenShake: boolean) {
    if (reduced || typeof element.animate !== "function") return;
    const box = element.getBoundingClientRect();
    element.animate(
      [{ transform: `translate(${from.left - box.left}px, ${from.top - box.top}px)` }, { transform: "none" }],
      { duration: 340, easing: EASE },
    );
    if (thenShake) shake(element, 340);
  }

  function refuse(element: HTMLElement, status: Status) {
    notify(status === "publishing" ? PUBLISHING_MESSAGE : LOCKED_MESSAGE, "warn");
    shake(element);
  }

  function revealDay(day: number) {
    rootRef.current
      ?.querySelector<HTMLElement>(`[data-day="${day}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced ? "auto" : "smooth" });
  }

  function placeGhost(press: Press) {
    const ghost = ghostRef.current;
    const root = rootRef.current;
    if (!ghost || !root) return;
    const box = root.getBoundingClientRect();
    ghost.style.transform = `translate3d(${press.lastX - box.left - press.offX}px, ${press.lastY - box.top - press.offY}px, 0)`;
  }

  function updateTarget(x: number, y: number) {
    const root = rootRef.current;
    const hit = document.elementFromPoint(x, y);
    const cell = hit instanceof Element ? hit.closest<HTMLElement>("[data-day]") : null;
    // In the gaps between days, keep the last target so it doesn't flicker.
    if (!cell && hit instanceof Element && hit.closest("[data-grid]") && root?.contains(hit)) return;
    const day = cell && root?.contains(cell) ? Number(cell.dataset.day) : null;
    if (day === targetRef.current) return;
    targetRef.current = day;
    setDrag((current) => (current ? { ...current, target: day } : current));
  }

  /** On narrow screens the week scrolls sideways; dragging near an edge scrolls it along. */
  function autoScroll(x: number) {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    const box = scroller.getBoundingClientRect();
    if (x < box.left + 40) scroller.scrollLeft -= 12;
    else if (x > box.right - 40) scroller.scrollLeft += 12;
  }

  function endDrag() {
    targetRef.current = null;
    setDrag(null);
  }

  // ---- Chip: pointer -------------------------------------------------------------------------

  function onChipPointerDown(event: PointerEvent<HTMLButtonElement>, post: Post, status: Status) {
    suppressClickRef.current = false;
    pointerTypeRef.current = event.pointerType;
    if (event.button !== 0 || heldRef.current || pressRef.current) return;
    const movable = canMove(status);
    const mouse = event.pointerType === "mouse";
    pressRef.current = {
      id: post.id,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      offX: 0,
      offY: 0,
      movable,
      mouse,
      phase: "pressed",
    };
    // Touch on a fixed post keeps scrolling the page, so only capture what can be dragged.
    if (movable || mouse) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onChipPointerMove(event: PointerEvent<HTMLButtonElement>, post: Post, status: Status) {
    const press = pressRef.current;
    if (!press || press.pointerId !== event.pointerId) return;
    press.lastX = event.clientX;
    press.lastY = event.clientY;
    if (press.phase === "pressed") {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_THRESHOLD) return;
      if (!press.movable) {
        // A mouse trying to drag a fixed post gets told why; a finger is just scrolling the page.
        press.phase = "refused";
        if (press.mouse) {
          suppressClickRef.current = true;
          setPopover(null);
          refuse(event.currentTarget, status);
        }
        return;
      }
      suppressClickRef.current = true;
      setPopover(null);
      const box = event.currentTarget.getBoundingClientRect();
      press.phase = "dragging";
      press.offX = press.x - box.left;
      press.offY = press.y - box.top;
      targetRef.current = post.day;
      setDrag({ id: post.id, target: post.day, width: box.width });
    }
    if (press.phase !== "dragging") return;
    placeGhost(press);
    autoScroll(event.clientX);
    updateTarget(event.clientX, event.clientY);
  }

  function onChipPointerUp(event: PointerEvent<HTMLButtonElement>, post: Post, status: Status) {
    const press = pressRef.current;
    if (!press || press.pointerId !== event.pointerId) return;
    pressRef.current = null;
    if (press.phase !== "dragging") return;
    const target = targetRef.current;
    const from = { left: event.clientX - press.offX, top: event.clientY - press.offY };
    endDrag();
    const outcome = dropOutcome(post, status, target);
    if (outcome === "moved" && target !== null) {
      flipRef.current = { id: post.id, ...from };
      setPosts((list) => movePost(list, post.id, target));
      notify(moveMessage(post, target), "good");
    } else if (outcome === "past") {
      springBack(event.currentTarget, from, true);
      notify(PAST_MESSAGE, "warn");
    } else if (outcome === "locked") {
      // The post started going out while it was being dragged.
      springBack(event.currentTarget, from, true);
      notify(status === "publishing" ? PUBLISHING_MESSAGE : LOCKED_MESSAGE, "warn");
    } else {
      springBack(event.currentTarget, from, false);
    }
  }

  function onChipPointerCancel(event: PointerEvent<HTMLButtonElement>) {
    const press = pressRef.current;
    if (!press || press.pointerId !== event.pointerId) return;
    pressRef.current = null;
    if (press.phase === "dragging") endDrag();
  }

  function onChipPointerEnter(event: PointerEvent<HTMLButtonElement>, post: Post) {
    if (event.pointerType !== "mouse" || pressRef.current || heldRef.current) return;
    openPopover(post.id, "hover", event.currentTarget);
  }

  function onChipPointerLeave(event: PointerEvent<HTMLButtonElement>, post: Post) {
    if (event.pointerType !== "mouse") return;
    setPopover((current) => (current && current.id === post.id && current.via === "hover" ? null : current));
  }

  function onChipClick(event: MouseEvent<HTMLButtonElement>, post: Post) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    // Keyboard clicks are handled on keydown; a mouse already sees the popover on hover.
    if (event.detail === 0 || pointerTypeRef.current === "mouse") return;
    if (popover?.id === post.id) setPopover(null);
    else openPopover(post.id, "tap", event.currentTarget);
  }

  // ---- Chip: focus and keyboard --------------------------------------------------------------

  function onChipFocus(event: FocusEvent<HTMLButtonElement>, post: Post) {
    if (heldRef.current || pressRef.current) return;
    let keyboard = false;
    try {
      keyboard = event.currentTarget.matches(":focus-visible");
    } catch {
      keyboard = false;
    }
    if (keyboard) openPopover(post.id, "focus", event.currentTarget);
  }

  function onChipBlur(post: Post) {
    if (heldRef.current?.id === post.id) {
      setHeldBoth(null);
      say(`Move cancelled, ‘${post.title}’ stays on ${dayLabel(post.day)}`);
    }
    setPopover((current) => (current && current.id === post.id && current.via === "focus" ? null : current));
  }

  function dropHeld(element: HTMLElement, post: Post, status: Status, target: number) {
    setHeldBoth(null);
    const outcome = dropOutcome(post, status, target);
    if (outcome === "locked") {
      refuse(element, status);
    } else if (outcome === "past") {
      notify(PAST_MESSAGE, "warn");
      shake(element);
    } else if (outcome === "moved") {
      const box = element.getBoundingClientRect();
      flipRef.current = { id: post.id, left: box.left, top: box.top };
      focusRef.current = post.id;
      setPosts((list) => movePost(list, post.id, target));
      notify(moveMessage(post, target), "good");
    } else {
      say(`‘${post.title}’ stays on ${dayLabel(post.day)}`);
    }
  }

  function onChipKeyDown(event: KeyboardEvent<HTMLButtonElement>, post: Post, status: Status) {
    const element = event.currentTarget;
    const press = pressRef.current;
    if (press?.phase === "dragging") {
      if (event.key === "Escape") {
        event.preventDefault();
        pressRef.current = null;
        if (element.hasPointerCapture(press.pointerId)) element.releasePointerCapture(press.pointerId);
        endDrag();
        springBack(element, { left: press.lastX - press.offX, top: press.lastY - press.offY }, false);
        say("Move cancelled");
      }
      return;
    }

    const current = heldRef.current;
    if (current && current.id === post.id) {
      if (event.key === "Escape") {
        event.preventDefault();
        setHeldBoth(null);
        say(`Move cancelled, ‘${post.title}’ stays on ${dayLabel(post.day)}`);
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) dropHeld(element, post, status, current.target);
        return;
      }
      const next = stepTarget(current.target, event.key);
      if (!next) return;
      event.preventDefault();
      if (next.blocked === "past") {
        notify(PAST_MESSAGE, "warn");
      } else if (next.blocked === "end") {
        say(END_MESSAGE);
      } else {
        setHeldBoth({ id: post.id, target: next.day });
        revealDay(next.day);
        say(next.day === post.day ? `${dayLabel(next.day)}, where it is now` : dayLabel(next.day));
      }
      return;
    }

    if (event.key === "Escape") {
      setPopover(null);
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (event.repeat) return;
    if (!canMove(status)) {
      refuse(element, status);
      return;
    }
    setPopover(null);
    setHeldBoth({ id: post.id, target: post.day });
    say(`Picked up ‘${post.title}’, choose a day with the arrow keys`);
  }

  // ---- Calendar ------------------------------------------------------------------------------

  function addDraft(day: number) {
    if (added >= MAX_NEW_DRAFTS) return;
    const draft = newDraft(day, added + 1);
    setAdded(added + 1);
    setPosts((list) => [...list, draft]);
    setFreshId(draft.id);
    focusRef.current = draft.id;
    notify(`Added a draft on ${dayLabel(day)}`, "info");
  }

  function replay() {
    pressRef.current = null;
    targetRef.current = null;
    setHeldBoth(null);
    setReplays((count) => count + 1);
    setPosts(SAMPLE_POSTS);
    setAdded(0);
    setFreshId(null);
    setPopover(null);
    setDrag(null);
    setToasts([]);
    say("Replaying with the sample posts");
  }

  const days = postsByDay(posts);
  const order = staggerOrder(days);
  const entering = run > 0 && step === 0 && !reduced;
  const movingId = drag?.id ?? held?.id ?? null;
  const movingTarget = drag ? drag.target : held ? held.target : null;
  const movingPost = movingId ? posts.find((post) => post.id === movingId) : undefined;
  const counts = statusCounts(posts.map((post) => displayStatus(post, step)));
  const livePost = posts.find((post) => post.id === LIVE_POST_ID);
  const liveOnToday = livePost !== undefined && livePost.day === TODAY && livePost.status === "scheduled";
  const showLiveToast = liveOnToday && step >= LIVE_STEP.published && liveToastDone !== run;
  const popPost = popover && !movingId ? posts.find((post) => post.id === popover.id) : undefined;
  const dragPost = drag ? posts.find((post) => post.id === drag.id) : undefined;

  function renderChip(post: Post) {
    const status = displayStatus(post, step);
    const movable = canMove(status);
    const live =
      post.id === LIVE_POST_ID && liveOnToday && step >= LIVE_STEP.publishing
        ? step >= LIVE_STEP.published
          ? "done"
          : "publishing"
        : undefined;
    const descId = `${uid}-${post.id}`;
    return (
      <>
        <button
          type="button"
          className={styles.chip}
          data-chip={post.id}
          data-status={status}
          data-movable={movable ? "" : undefined}
          data-lifted={movingId === post.id ? (drag ? "drag" : "held") : undefined}
          data-fresh={freshId === post.id ? "" : undefined}
          data-live={live}
          data-open={popPost?.id === post.id ? "" : undefined}
          style={{ "--i": order.get(post.id) ?? 0 } as CSSProperties}
          aria-label={post.title}
          aria-describedby={descId}
          onPointerDown={(event) => onChipPointerDown(event, post, status)}
          onPointerMove={(event) => onChipPointerMove(event, post, status)}
          onPointerUp={(event) => onChipPointerUp(event, post, status)}
          onPointerCancel={onChipPointerCancel}
          onPointerEnter={(event) => onChipPointerEnter(event, post)}
          onPointerLeave={(event) => onChipPointerLeave(event, post)}
          onClick={(event) => onChipClick(event, post)}
          onFocus={(event) => onChipFocus(event, post)}
          onBlur={() => onChipBlur(post)}
          onKeyDown={(event) => onChipKeyDown(event, post, status)}
          onAnimationEnd={(event: AnimationEvent<HTMLButtonElement>) => {
            if (freshId === post.id && event.target === event.currentTarget) setFreshId(null);
          }}
        >
          <ChipBody post={post} status={status} />
        </button>
        {/* Hidden from reading order; aria-describedby still reads it. */}
        <span id={descId} hidden>
          {describePost(post, status, nameOf, movable)}
        </span>
      </>
    );
  }

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-phase={run === 0 ? "idle" : "run"}
      data-entering={entering ? "" : undefined}
      data-moving={movingId ? "" : undefined}
    >
      <div className={styles.header}>
        <div className={styles.heading}>
          <p className={styles.month}>March</p>
          <p className={styles.range}>{RANGE_LABEL} · 3 weeks</p>
        </div>
        <div className={styles.accounts}>
          <span className={styles.stack}>
            {PLATFORM_ORDER.map((platform) => (
              <PlatformIcon
                key={platform}
                platform={platform}
                size={20}
                className={styles.avatar}
                title={`${PLATFORMS[platform].name}, ${PLATFORMS[platform].account}`}
              />
            ))}
          </span>
          <span>4 accounts</span>
        </div>
        <button type="button" className={styles.replay} onClick={replay}>
          <ReplayIcon />
          Replay
        </button>
      </div>

      <div className={styles.scroller} ref={scrollerRef} onScroll={() => popover && setPopover(null)}>
        <div className={styles.board}>
          <div className={styles.weekdays} aria-hidden="true">
            {WEEKDAYS.map((weekday) => (
              <span key={weekday}>{weekday}</span>
            ))}
          </div>
          <ol key={run} className={styles.grid} data-grid="" aria-label={`Content calendar, ${RANGE_LABEL}`}>
            {days.map((list, day) => {
              const past = isPast(day);
              const today = day === TODAY;
              const target = movingTarget === day;
              const canAdd = !past && list.length === 0 && added < MAX_NEW_DRAFTS && !movingId;
              return (
                <li
                  key={day}
                  className={styles.day}
                  data-day={day}
                  data-past={past ? "" : undefined}
                  data-today={today ? "" : undefined}
                  data-target={target ? (past ? "past" : "ok") : undefined}
                  style={{ "--d": day } as CSSProperties}
                >
                  <div className={styles.dayHead}>
                    <h4 className={styles.date}>
                      <span aria-hidden="true">{day === 0 ? `Mar ${dateOf(day)}` : dateOf(day)}</span>
                      <span className={styles.srOnly}>
                        {dayLongLabel(day)}
                        {today ? ", today" : ""}
                      </span>
                    </h4>
                    {today && (
                      <span className={styles.todayTag} aria-hidden="true">
                        Today
                      </span>
                    )}
                    {target && (
                      <span className={styles.dropTag} aria-hidden="true">
                        {past ? "Past day" : day === movingPost?.day ? "Current" : "Drop here"}
                      </span>
                    )}
                  </div>
                  {list.length > 0 && (
                    <ul className={styles.posts}>
                      {list.map((post) => (
                        <li key={post.id}>{renderChip(post)}</li>
                      ))}
                    </ul>
                  )}
                  {canAdd && (
                    <button
                      type="button"
                      className={styles.add}
                      aria-label={`Add a draft on ${dayLabel(day)}`}
                      onClick={() => addDraft(day)}
                    >
                      <PlusIcon />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <div className={styles.footer}>
        <ul className={styles.legend} aria-label="Posts by status">
          {counts.map(([status, count]) => (
            <li key={status} data-status={status}>
              <StatusIcon status={status} />
              <span key={count} className={styles.count}>
                {count}
              </span>
              <span className={styles.legendLabel}>{STATUS_LABEL[status]}</span>
            </li>
          ))}
        </ul>
        <p className={styles.swipe}>Swipe sideways for the whole week</p>
      </div>

      {popover && popPost && (
        <PostPopover
          key={popPost.id}
          popover={popover}
          post={popPost}
          status={displayStatus(popPost, step)}
        />
      )}

      <div
        ref={ghostRef}
        className={styles.ghost}
        aria-hidden="true"
        data-on={dragPost ? "" : undefined}
        style={{ width: drag?.width }}
      >
        {dragPost && (
          <div className={`${styles.chip} ${styles.ghostChip}`} data-status={displayStatus(dragPost, step)}>
            <ChipBody post={dragPost} status={displayStatus(dragPost, step)} />
          </div>
        )}
      </div>

      <div className={styles.toasts} aria-hidden="true">
        {showLiveToast && livePost && (
          <ToastView
            key={`live-${run}`}
            tone="good"
            text={`Published to ${livePost.platforms.length} accounts`}
            platforms={livePost.platforms}
            onDone={() => setLiveToastDone(run)}
          />
        )}
        {toasts.map((toast) => (
          <ToastView key={toast.key} tone={toast.tone} text={toast.text} onDone={() => dismissToast(toast.key)} />
        ))}
      </div>

      <p className={styles.srOnly} aria-live="polite">
        {announcement.text}
        {announcement.n % 2 ? "\u00a0" : ""}
      </p>
    </div>
  );
}

function ChipBody({ post, status }: { post: Post; status: Status }) {
  return (
    <>
      <span className={styles.chipTop}>
        <span className={styles.time}>{post.time}</span>
        <span className={styles.icons}>
          {post.platforms.map((platform) => (
            <PlatformIcon key={platform} platform={platform} size={13} />
          ))}
        </span>
      </span>
      <span className={styles.title}>{post.title}</span>
      <span className={styles.chipFoot}>
        <span className={styles.status}>
          <StatusIcon key={status} status={status} />
          {STATUS_LABEL[status]}
        </span>
        <span className={styles.format}>{post.format}</span>
      </span>
    </>
  );
}

function PostPopover({ popover, post, status }: { popover: PopoverState; post: Post; status: Status }) {
  const hint = canMove(status)
    ? "Drag it to another day, or press Enter"
    : status === "publishing"
      ? "Going out now"
      : status === "failed"
        ? "Stays on its day"
        : "Stays on the day it went out";
  return (
    <div
      className={styles.popover}
      data-place={popover.place}
      style={
        {
          left: popover.left,
          top: popover.top,
          width: popover.width,
          "--caret": `${popover.caret}px`,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <div className={styles.popInner}>
        <div className={styles.popHead}>
          <span className={styles.format}>{post.format}</span>
          <span className={styles.popWhen}>
            {dayLabel(post.day)} · {post.time}
          </span>
        </div>
        <p className={styles.popTitle}>{post.title}</p>
        <ul className={styles.popAccounts}>
          {post.platforms.map((platform) => {
            const result = accountStatus(post, status, platform);
            return (
              <li key={platform}>
                <PlatformIcon platform={platform} size={16} />
                <span className={styles.popAccount}>{PLATFORMS[platform].account}</span>
                <span className={styles.popNetwork}>{PLATFORMS[platform].name}</span>
                {result && (
                  <span className={styles.popMark} data-status={result}>
                    <StatusIcon status={result} size={12} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p className={styles.popStatus} data-status={status}>
          <StatusIcon status={status} size={12} />
          {statusLine(post, status, nameOf)}
        </p>
        <p className={styles.popHint}>{hint}</p>
      </div>
    </div>
  );
}

function ToastView({
  tone,
  text,
  platforms,
  onDone,
}: {
  tone: Tone;
  text: string;
  platforms?: readonly Platform[];
  onDone: () => void;
}) {
  return (
    <div
      className={styles.toast}
      data-tone={tone}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onDone();
      }}
    >
      <div className={styles.toastInner}>
        <span className={styles.toastIcon}>
          {tone === "warn" ? <WarnIcon /> : <StatusIcon status={tone === "good" ? "published" : "draft"} size={14} />}
        </span>
        <span>{text}</span>
        {platforms && (
          <span className={styles.toastIcons}>
            {platforms.map((platform) => (
              <PlatformIcon key={platform} platform={platform} size={14} />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

/** Status marks: each status has its own shape, so colour is never the only signal. */
function StatusIcon({ status, size = 11 }: { status: Status; size?: number }) {
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg
      viewBox="0 0 12 12"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={status === "publishing" ? styles.spin : undefined}
    >
      {status === "published" && (
        <>
          <circle cx="6" cy="6" r="5.1" {...line} />
          <path d="M3.7 6.1l1.6 1.6 3-3.2" {...line} />
        </>
      )}
      {status === "scheduled" && (
        <>
          <circle cx="6" cy="6" r="5.1" {...line} />
          <path d="M6 3.3V6l1.8 1.2" {...line} />
        </>
      )}
      {status === "draft" && <path d="M2.2 9.8l.5-2.3 5-5 1.8 1.8-5 5zM6.9 3.3l1.8 1.8" {...line} />}
      {status === "failed" && (
        <>
          <circle cx="6" cy="6" r="5.1" {...line} />
          <path d="M4.3 4.3l3.4 3.4M7.7 4.3L4.3 7.7" {...line} />
        </>
      )}
      {status === "partial" && (
        <>
          <circle cx="6" cy="6" r="5.1" {...line} />
          <path d="M6 1.6a4.4 4.4 0 0 1 0 8.8z" fill="currentColor" />
        </>
      )}
      {status === "publishing" && (
        <>
          <circle cx="6" cy="6" r="4.6" {...line} opacity="0.3" />
          <path d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6" {...line} />
        </>
      )}
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" focusable="false">
      <circle cx="6" cy="6" r="5.1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6 3.4v3.1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="6" cy="8.5" r="0.8" fill="currentColor" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v2.6h2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

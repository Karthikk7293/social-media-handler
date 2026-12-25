"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useInView, useReducedMotion, useTimeline } from "./hooks";
import { PLATFORMS, PLATFORM_ORDER, PlatformIcon, type Platform } from "./platforms";
import {
  DELAYS,
  EARLIER,
  END,
  SCENARIOS,
  TYPE_TICKS,
  TYPE_TICK_MS,
  arrivalLabel,
  earlierFor,
  phaseState,
  replyAsLabel,
  sentLabel,
  stageOf,
  timeUntil,
  typedText,
  type Person,
  type Scenario,
} from "./inbox-scenarios";
import styles from "./inbox.module.css";

/*
 * Engage: a message arrives on a platform, travels into Social Media Handler's inbox, opens, and
 * the reply goes back out from the same account. An interactive representation with sample data,
 * not the real app's screens and not any platform's own interface.
 */

const NEW_ID = "new";
/** The visitor went back to the list (narrow frames), so no conversation is open. */
const LIST = "list";
const TOAST_MS = DELAYS[4] + DELAYS[5];

/** A boolean as a data attribute: present when true, absent when false. */
function flag(on: boolean): "" | undefined {
  return on ? "" : undefined;
}

export function InboxDemo() {
  const [cardRef, inView] = useInView<HTMLDivElement>({ threshold: 0.5 });
  const reduced = useReducedMotion();
  const [platform, setPlatform] = useState<Platform>("instagram");
  const [clicks, setClicks] = useState(0);
  const [live, setLive] = useState("");
  // 0 means not started. The first run starts when the platform card scrolls into view; every
  // platform pick and every Replay starts a new one.
  const runId = clicks > 0 ? clicks + 1 : inView ? 1 : 0;

  // Announcements run on their own timers, kept in step with the timeline through timeUntil().
  useEffect(() => {
    if (runId === 0 || (reduced && clicks === 0)) return;
    const { name, account } = PLATFORMS[platform];
    const arrived = `${arrivalLabel(SCENARIOS[platform], name)}.`;
    const sent = `${sentLabel(account, name)}.`;
    const timers = [window.setTimeout(() => setLive(""), 0)];
    if (reduced) {
      timers.push(window.setTimeout(() => setLive(`${arrived} ${sent}`), 150));
    } else {
      timers.push(window.setTimeout(() => setLive(arrived), timeUntil(4)));
      timers.push(window.setTimeout(() => setLive(sent), timeUntil(7)));
    }
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [runId, platform, reduced, clicks]);

  function pick(next: Platform) {
    setPlatform(next);
    setClicks((count) => count + 1);
  }

  const index = PLATFORM_ORDER.indexOf(platform);
  const pickerStyle = { "--i": index, "--col": index % 2, "--row": Math.floor(index / 2) } as CSSProperties;

  return (
    <div className={styles.demo}>
      <div className={styles.inner}>
        <div className={styles.controls}>
          <div className={styles.picker} role="group" aria-label="Where the message comes from" style={pickerStyle}>
            <span className={styles.pill} aria-hidden="true" />
            {PLATFORM_ORDER.map((option) => (
              <button
                key={option}
                type="button"
                className={styles.pick}
                aria-pressed={option === platform}
                onClick={() => pick(option)}
              >
                <PlatformIcon platform={option} size={16} className={styles.pickIcon} />
                {PLATFORMS[option].name}
              </button>
            ))}
          </div>
          <button type="button" className={styles.replay} onClick={() => setClicks((count) => count + 1)}>
            <ReplayIcon />
            Replay
          </button>
        </div>

        {/* A new key per run gives every run fresh state, so nothing from the last run flashes. */}
        <Stage key={runId} platform={platform} run={runId > 0 ? 1 : 0} reduced={reduced} cardRef={cardRef} />

        <p className={styles.srOnly} aria-live="polite">
          {live}
        </p>
      </div>
    </div>
  );
}

type Conversation = {
  id: string;
  platform: Platform;
  person: Person;
  kind: string;
  context?: string;
  message: string;
  time: string;
  reply: string;
  replied: boolean;
  composing: boolean;
  draft: string;
  sending: boolean;
};

type Row = {
  id: string;
  platform: Platform;
  person: Person;
  preview: string;
  time: string;
  unread: boolean;
  fresh: boolean;
};

function Stage({
  platform,
  run,
  reduced,
  cardRef,
}: {
  platform: Platform;
  run: number;
  reduced: boolean;
  cardRef: RefObject<HTMLDivElement | null>;
}) {
  const timelineStep = useTimeline(DELAYS, run, reduced);
  const step = reduced ? END : timelineStep;
  const at = stageOf(step);
  const scenario = SCENARIOS[platform];
  const { name: platformName, account } = PLATFORMS[platform];

  // null follows the story; otherwise the conversation the visitor opened, or LIST.
  const [choice, setChoice] = useState<string | null>(null);
  // Once the visitor has had the new conversation open, it stays read.
  const [readNew, setReadNew] = useState(false);
  const [tick, setTick] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  const composing = at.composing;
  useEffect(() => {
    if (!composing) return;
    let count = 0;
    const id = window.setInterval(() => {
      count += 1;
      setTick(count);
      if (count >= TYPE_TICKS) window.clearInterval(id);
    }, TYPE_TICK_MS);
    return () => window.clearInterval(id);
  }, [composing]);

  const openId = choice === null ? (at.opened ? NEW_ID : null) : choice === LIST ? null : choice;

  const rows: Row[] = [];
  if (at.arrived) {
    rows.push({
      id: NEW_ID,
      platform,
      person: scenario,
      preview: at.sent ? `You: ${scenario.reply}` : scenario.message,
      time: "now",
      unread: openId !== NEW_ID && !readNew && !at.sent,
      fresh: true,
    });
  }
  for (const earlier of earlierFor(platform)) {
    rows.push({
      id: earlier.id,
      platform: earlier.platform,
      person: earlier,
      preview: `You: ${earlier.reply}`,
      time: earlier.time,
      unread: false,
      fresh: false,
    });
  }

  let conversation: Conversation | null = null;
  if (openId === NEW_ID) {
    conversation = {
      id: NEW_ID,
      platform,
      person: scenario,
      kind: scenario.kind,
      context: scenario.context,
      message: scenario.message,
      time: "now",
      reply: scenario.reply,
      replied: at.sent,
      composing,
      draft: composing ? typedText(scenario.reply, tick) : "",
      sending: at.packetOut,
    };
  } else if (openId) {
    const earlier = EARLIER.find((item) => item.id === openId);
    if (earlier) {
      conversation = {
        id: earlier.id,
        platform: earlier.platform,
        person: earlier,
        kind: earlier.kind,
        message: earlier.message,
        time: earlier.time,
        reply: earlier.reply,
        replied: true,
        composing: false,
        draft: "",
        sending: false,
      };
    }
  }

  function open(id: string) {
    flushSync(() => {
      if (openId === NEW_ID) setReadNew(true);
      setChoice(id);
    });
    // On narrow frames the thread replaces the list, so focus follows it.
    const back = backRef.current;
    if (back && back.getClientRects().length > 0) back.focus();
  }

  function backToList() {
    const from = openId;
    flushSync(() => {
      if (from === NEW_ID) setReadNew(true);
      setChoice(LIST);
    });
    if (from) listRef.current?.querySelector<HTMLButtonElement>(`[data-id="${from}"]`)?.focus();
  }

  const flow = at.packetIn ? "in" : at.packetOut ? "out" : undefined;
  const phases = [`Arrives on ${platformName}`, "Lands in the inbox", `Answered as ${account}`];

  return (
    <>
      <div className={styles.stage}>
        <PlatformCard scenario={scenario} at={at} cardRef={cardRef} />

        <Connector flow={flow} />

        <div className={styles.inbox}>
          <div className={styles.inboxHead}>
            <p className={styles.inboxTitle}>
              Social Media Handler <span aria-hidden="true">·</span> Inbox
            </p>
            <ul className={styles.accounts} aria-label="Connected accounts">
              {PLATFORM_ORDER.map((option) => (
                <li key={option} data-ping={flag(at.toast && option === platform)}>
                  <PlatformIcon platform={option} size={14} title={PLATFORMS[option].name} />
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.inboxBody} data-open={flag(openId !== null)}>
            <ul
              ref={listRef}
              className={styles.list}
              aria-label="Conversations"
              data-arriving={flag(at.toast && !reduced)}
            >
              {rows.map((row) => (
                <li key={row.id} className={row.fresh ? styles.fresh : undefined}>
                  <button
                    type="button"
                    className={styles.row}
                    data-id={row.id}
                    data-unread={flag(row.unread)}
                    aria-current={openId === row.id ? "true" : undefined}
                    onClick={() => open(row.id)}
                  >
                    {row.fresh && <span className={styles.sheen} aria-hidden="true" />}
                    <Avatar person={row.person} platform={row.platform} />
                    <span className={styles.rowMain}>
                      <span className={styles.rowTop}>
                        <span className={styles.rowName}>
                          {row.person.name}
                          <span className={styles.srOnly}>, {PLATFORMS[row.platform].name}</span>
                        </span>
                        <span className={styles.rowTime}>{row.time}</span>
                      </span>
                      <span className={styles.rowPreview}>{row.preview}</span>
                    </span>
                    {row.unread && (
                      <span className={styles.unread}>
                        <span className={styles.srOnly}>Unread</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>

            <Thread key={openId ?? "none"} conversation={conversation} backRef={backRef} onBack={backToList} />
          </div>

          <div className={styles.toast} data-on={flag(at.toast)} aria-hidden="true">
            <PlatformIcon platform={platform} size={18} />
            <span className={styles.toastText}>
              <span className={styles.toastTitle}>{arrivalLabel(scenario, platformName)}</span>
              <span className={styles.toastMeta}>to {account} · now</span>
            </span>
            <span className={styles.toastTimer} style={{ animationDuration: `${TOAST_MS}ms` }} />
          </div>
        </div>
      </div>

      <ol className={styles.progress} aria-label="What happens">
        {phases.map((label, phase) => {
          const state = phaseState(step, phase);
          return (
            <li key={phase} className={styles.phase} data-state={state}>
              <span className={styles.phaseMark} aria-hidden="true">
                {state === "done" ? <CheckIcon /> : phase + 1}
              </span>
              <span className={styles.phaseLabel}>
                {label}
                <span className={styles.srOnly}>
                  {state === "done" ? ", done" : state === "active" ? ", in progress" : ""}
                </span>
              </span>
              {phase < phases.length - 1 && (
                <span className={styles.phaseBar} aria-hidden="true">
                  <span />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

type Moment = ReturnType<typeof stageOf>;

/** The platform side: generic, dark, and nothing like the platform's own interface. */
function PlatformCard({
  scenario,
  at,
  cardRef,
}: {
  scenario: Scenario;
  at: Moment;
  cardRef: RefObject<HTMLDivElement | null>;
}) {
  const { name: platformName, account } = PLATFORMS[scenario.platform];
  const chat = scenario.layout === "chat";
  return (
    <div ref={cardRef} className={styles.card} data-layout={scenario.layout}>
      <div className={styles.cardHead}>
        <PlatformIcon platform={scenario.platform} size={24} />
        <div className={styles.cardHeadText}>
          <p className={styles.cardTitle}>On {platformName}</p>
          <p className={styles.cardSub}>{scenario.kind}</p>
        </div>
      </div>

      <div className={styles.cardBody}>
        {scenario.context ? (
          <div className={styles.context}>
            <ShortThumb />
            <span className={styles.contextText}>
              <span className={styles.contextKicker}>Your Short</span>
              {scenario.context}
            </span>
          </div>
        ) : (
          <p className={styles.today}>Today</p>
        )}

        <div className={styles.slot}>
          <div className={styles.typing} data-on={flag(at.typing)} aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          {chat ? (
            <div className={`${styles.theirs} ${styles.appear}`} data-on={flag(at.message)}>
              <Avatar person={scenario} small />
              <p className={styles.bubble}>{scenario.message}</p>
            </div>
          ) : (
            <div className={`${styles.comment} ${styles.appear}`} data-on={flag(at.message)}>
              <Avatar person={scenario} small />
              <div className={styles.commentMain}>
                <p className={styles.who}>
                  <span className={styles.whoName}>{scenario.name}</span> {scenario.handle} · now
                </p>
                <p className={styles.commentText}>{scenario.message}</p>
              </div>
            </div>
          )}
        </div>

        {chat ? (
          <div className={`${styles.ours} ${styles.appear}`} data-on={flag(at.seen)}>
            <p className={styles.bubbleOurs}>{scenario.reply}</p>
            <p className={styles.meta}>
              <CheckIcon />
              {scenario.delivered}
            </p>
          </div>
        ) : (
          <div className={`${styles.comment} ${styles.commentReply} ${styles.appear}`} data-on={flag(at.seen)}>
            <ShopAvatar />
            <div className={styles.commentMain}>
              <p className={styles.who}>
                <span className={styles.whoName}>{account}</span> · now
              </p>
              <p className={styles.commentText}>{scenario.reply}</p>
              <p className={styles.meta}>
                <CheckIcon />
                {scenario.delivered}
              </p>
            </div>
          </div>
        )}
      </div>

      <p className={styles.cardComposer} aria-hidden="true">
        {chat ? "Message" : "Add a reply"}
      </p>
    </div>
  );
}

/** The line between the platform and the inbox, with a packet that travels along it. */
function Connector({ flow }: { flow?: "in" | "out" }) {
  return (
    <div className={styles.connector} data-flow={flow} aria-hidden="true">
      <span className={styles.port} />
      <span className={styles.track}>
        <span className={styles.fill} />
        <span className={styles.packet}>
          <span className={styles.dot} />
        </span>
      </span>
      <span className={styles.port} />
    </div>
  );
}

function Thread({
  conversation,
  backRef,
  onBack,
}: {
  conversation: Conversation | null;
  backRef: RefObject<HTMLButtonElement | null>;
  onBack: () => void;
}) {
  if (!conversation) {
    return (
      <div className={styles.thread}>
        <div className={styles.emptyThread}>
          <ChatIcon />
          <p className={styles.emptyTitle}>No conversation open</p>
          <p>Comments, messages and mentions from every account land here.</p>
        </div>
      </div>
    );
  }

  const { name: platformName, account } = PLATFORMS[conversation.platform];
  const { person } = conversation;
  return (
    <div className={styles.thread}>
      <div className={styles.threadHead}>
        <button ref={backRef} type="button" className={styles.back} onClick={onBack} aria-label="Back to inbox">
          <ChevronIcon />
          Inbox
        </button>
        <Avatar person={person} platform={conversation.platform} />
        <div className={styles.threadWho}>
          <p className={styles.threadName}>{person.name}</p>
          <p className={styles.threadMeta}>
            {conversation.kind} · {person.handle}
          </p>
        </div>
      </div>

      <ul className={styles.messages} aria-label={`Conversation with ${person.name}`}>
        {conversation.context && (
          <li className={styles.contextLine}>
            <PlayIcon />
            On your Short: {conversation.context}
          </li>
        )}
        <li className={styles.msg}>
          <p className={styles.bubble}>{conversation.message}</p>
          <p className={styles.meta}>
            {person.name.split(" ")[0]} · {conversation.time}
          </p>
        </li>
        <li className={`${styles.msg} ${styles.msgOurs} ${styles.appear}`} data-on={flag(conversation.replied)}>
          <p className={styles.bubbleOurs}>{conversation.reply}</p>
          <p className={styles.meta}>
            <CheckIcon />
            Sent from {account}
          </p>
        </li>
      </ul>

      <div className={styles.composer}>
        <p className={styles.replyAs}>
          <PlatformIcon platform={conversation.platform} size={14} />
          {replyAsLabel(account, platformName)}
        </p>
        <div className={styles.replyBox} data-typing={flag(conversation.composing)}>
          <div className={styles.draft}>
            <p className={styles.draftText}>
              {conversation.draft ||
                (!conversation.composing && <span className={styles.placeholder}>Write a reply</span>)}
              {conversation.composing && <span className={styles.caret} aria-hidden="true" />}
            </p>
          </div>
          <span
            className={styles.send}
            data-ready={flag(conversation.draft.length > 0 || conversation.sending)}
            data-pressed={flag(conversation.sending)}
            aria-hidden="true"
          >
            <SendIcon />
          </span>
        </div>
      </div>
    </div>
  );
}

function Avatar({ person, platform, small = false }: { person: Person; platform?: Platform; small?: boolean }) {
  return (
    <span className={small ? `${styles.avatar} ${styles.avatarSmall}` : styles.avatar} data-tint={person.tint} aria-hidden="true">
      {person.initials}
      {platform && <PlatformIcon platform={platform} size={14} className={styles.avatarBadge} />}
    </span>
  );
}

/** Lumen & Leaf's own avatar: a leaf. */
function ShopAvatar() {
  return (
    <span className={`${styles.avatar} ${styles.avatarSmall} ${styles.shop}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="14" height="14" focusable="false">
        <path
          d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14m0 0 7-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/** A generic vertical video thumbnail: a potted plant and a play mark. */
function ShortThumb() {
  return (
    <svg className={styles.thumb} viewBox="0 0 26 42" width="26" height="42" aria-hidden="true" focusable="false">
      <rect width="26" height="42" rx="5" fill="#26332d" />
      <path d="M8 30h10l-1.4 7H9.4z" fill="#5b4a3a" />
      <path d="M13 30V17m0 6c-4 0-5.5-3-5.5-6 3.4 0 5.5 2 5.5 6m0-3c0-4 2.4-6.5 5.5-6.5 0 3.4-2 6.5-5.5 6.5" fill="none" stroke="#7fb89a" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M11 6.5v5l4-2.5z" fill="#d7dce5" opacity="0.85" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg className={styles.replayIcon} viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">
      <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
      <path d="m14.5 6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">
      <path d="M4.5 11.5 19.5 5l-5.2 14.5-3-6.2z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="m11.3 13.3 3.5-3.6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="M8 5.5v13L18.5 12z" fill="currentColor" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg className={styles.emptyIcon} viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      <path
        d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M8 10h8M8 13h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

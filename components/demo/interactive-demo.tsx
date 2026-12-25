import type { ReactNode } from "react";
import { LogoMark } from "@/components/shell/logo";
import { CalendarDemo } from "./calendar-demo";
import { GrowthDemo } from "./growth-demo";
import { InboxDemo } from "./inbox-demo";
import { PublishDemo } from "./publish-demo";
import styles from "./demo.module.css";

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.frame} data-reveal="">
      <div className={styles.frameBar}>
        <LogoMark className="size-4 shrink-0" />
        <span className={styles.frameTitle}>{title}</span>
        <span className={styles.sample}>Interactive · sample data</span>
      </div>
      <div className={styles.frameBody}>{children}</div>
    </div>
  );
}

function Stop({
  index,
  kicker,
  title,
  body,
  hint,
  frame,
  layout,
  children,
}: {
  index: number;
  kicker: string;
  title: string;
  body: string;
  hint: string;
  frame: string;
  layout: "full" | "split" | "split reverse";
  children: ReactNode;
}) {
  const classes = [styles.stop];
  if (layout !== "full") classes.push(styles.split);
  if (layout === "split reverse") classes.push(styles.reverse);
  return (
    <div className={classes.join(" ")}>
      <div className={styles.stopText} data-reveal="">
        <p className={styles.kicker}>
          {kicker}
          <span>0{index} / 04</span>
        </p>
        <h3 className={styles.stopTitle}>{title}</h3>
        <p className={styles.body}>{body}</p>
        <p className={styles.hint}>{hint}</p>
      </div>
      <Frame title={frame}>{children}</Frame>
    </div>
  );
}

/**
 * The interactive demo on /demo: the app's four core flows as animated, interactive
 * representations with sample data from Lumen & Leaf, a made-up plant shop. Nothing here talks to
 * the server or to a platform, and nothing is saved. A server component; each demo is its own
 * client component. Put it inside <RevealOnScroll> (./reveal-on-scroll.tsx) for the scroll reveal.
 */
export function InteractiveDemo() {
  return (
    <section className={styles.stage} aria-labelledby="demo-tour-title">
      <div className={styles.inner}>
        <div className={styles.head} data-reveal="">
          <p className={styles.eyebrow}>Plan · publish · engage · measure</p>
          <h2 id="demo-tour-title" className={styles.title}>
            How it works
          </h2>
          <p className={styles.lead}>
            The four things you do every day, each one working right here with posts, messages and numbers from Lumen
            &amp; Leaf, a made-up plant shop. Drag posts, press Publish, open messages and read the chart.
          </p>
          <p className={styles.badge}>Interactive demo · sample data</p>
        </div>

        <Stop
          index={1}
          kicker="Plan"
          title="Plan every account on one calendar"
          body="Drafts, scheduled posts and published posts sit on their days, across Instagram, Facebook, YouTube and X. Each one shows where it goes, its format and its status, with an icon and a word. Drag a draft or a scheduled post to a new day; published posts stay on the day they went out."
          hint="Drag a scheduled post or a draft to another day. With a keyboard, focus a post, press Enter, move it with the arrow keys and press Enter again."
          frame="Calendar"
          layout="full"
        >
          <CalendarDemo />
        </Stop>

        <Stop
          index={2}
          kicker="Publish"
          title="Write once, publish everywhere"
          body="Write the post once and choose the accounts. Each platform gets the format that suits it: a Reel on Instagram, a post on your Facebook Page, a Short on YouTube. Every account reports back on its own, so one failure never hides behind the other successes."
          hint="Choose where the post goes, then press Publish and watch it go out."
          frame="Compose"
          layout="split"
        >
          <PublishDemo />
        </Stop>

        <Stop
          index={3}
          kicker="Engage"
          title="Answer every message from one inbox"
          body="Comments, direct messages and mentions from all your connected accounts arrive in one list, marked with the platform and the account they came to. Open one to read the thread; your reply goes out from that same account, so you never switch apps."
          hint="Pick a platform to watch a message arrive and get an answer."
          frame="Inbox"
          layout="full"
        >
          <InboxDemo />
        </Stop>

        <Stop
          index={4}
          kicker="Measure"
          title="See what's working"
          body="Followers, views and engagement from every account, added up or one platform at a time, over 7, 30 or 90 days. Each number is compared with the period before, so you can tell at a glance what's growing."
          hint="Switch the platform or the period, then hover the chart or use the arrow keys to read each day."
          frame="Analytics"
          layout="split reverse"
        >
          <GrowthDemo />
        </Stop>
      </div>
    </section>
  );
}

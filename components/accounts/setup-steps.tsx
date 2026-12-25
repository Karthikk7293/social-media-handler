import Link from "next/link";
import { CircleCheck, CircleDashed, ExternalLink } from "lucide-react";
import { setupHref } from "@/lib/accounts-ui";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { Platform } from "@/lib/types";
import { CopyButton } from "./copy-button";

const CONSOLE_STEP: Record<Platform, string> = {
  instagram: "In your Meta app's Instagram settings, add the redirect URI below as a valid OAuth redirect URI.",
  facebook: "In your Meta app, add Facebook Login for Business and list the redirect URI below under Valid OAuth Redirect URIs.",
  youtube:
    "YouTube uses the same Google OAuth client as sign-in. In Google Cloud, enable the YouTube Data API v3 and the YouTube Analytics API, and add the redirect URI below to that client.",
  x: "In the X developer portal, set up user authentication with OAuth 2.0 (type: Web App, permissions: Read and write) and add the redirect URI below as a callback URL.",
};

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.8em] break-all text-ink">{children}</code>;
}

/** What the owner has to do before a platform can be connected: env vars, redirect URI, console. Only for people who may see the Setup page. */
export function SetupSteps({
  platform,
  env,
  redirectUri,
  scopes,
}: {
  platform: Platform;
  env: { name: string; set: boolean }[];
  redirectUri: string;
  scopes: string[];
}) {
  const info = PLATFORM_INFO[platform];
  return (
    <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm text-ink-2 marker:text-ink-3">
      <li>
        <p>
          {CONSOLE_STEP[platform]}{" "}
          <a
            href={info.developerConsoleUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-accent-text underline underline-offset-2"
          >
            Open the {platform === "youtube" ? "Google Cloud" : platform === "x" ? "X developer" : "Meta developer"} console
            <ExternalLink className="size-3.5" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </p>
        <div className="mt-2 flex items-center gap-1 rounded-lg border border-line bg-surface-2/60 py-1 pr-1 pl-3">
          <code className="min-w-0 flex-1 font-mono text-xs break-all text-ink">{redirectUri}</code>
          <CopyButton value={redirectUri} label={`Copy the ${info.name} redirect URI`} />
        </div>
      </li>
      <li>
        <p>Add these environment variables (Vercel project settings, or .env.local), then redeploy:</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {env.map((e) => (
            <li key={e.name} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs">
              {e.set ? <CircleCheck className="size-3.5 text-good" aria-hidden /> : <CircleDashed className="size-3.5 text-ink-3" aria-hidden />}
              <code className="font-mono text-ink">{e.name}</code>
              <span className="sr-only">{e.set ? "is set" : "is missing"}</span>
            </li>
          ))}
        </ul>
      </li>
      {scopes.length > 0 ? (
        <li>
          <p>Approve these permissions when you connect:</p>
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {scopes.map((s) => (
              <Code key={s}>{s.replace("https://www.googleapis.com/auth/", "")}</Code>
            ))}
          </p>
        </li>
      ) : null}
      <li>
        <p>
          Every step, with costs and limits, is on the{" "}
          <Link href={setupHref(platform)} className="font-medium text-accent-text underline underline-offset-2">
            Setup page
          </Link>
          .
        </p>
      </li>
    </ol>
  );
}

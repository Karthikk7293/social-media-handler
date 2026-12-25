import { test } from "node:test";
import assert from "node:assert/strict";
import { EARLY_ACCESS_HREF, SIGN_IN_TO_CONNECT_HREF, accountsAudience, getAddAccountOptions, setupHref } from "../lib/accounts-ui.ts";
import type { WorkspaceMode } from "../lib/types.ts";

const acct = (platform: string, status = "active") => ({
  id: `${platform}:1`,
  platform,
  externalId: "1",
  name: "A",
  handle: null,
  avatarUrl: null,
  connectedAt: "",
  lastSyncedAt: null,
  status,
  lastError: null,
});
const pm = (platform: string, state: string, accounts: unknown[] = [], liveData = true) => ({
  platform,
  state,
  liveData,
  livePublishing: true,
  reason: "",
  accounts,
  displayAccounts: accounts,
});
const demoPlatforms = { instagram: pm("instagram", "demo"), facebook: pm("facebook", "demo"), youtube: pm("youtube", "demo"), x: pm("x", "demo") };
const livePlatforms = {
  instagram: pm("instagram", "connected", [acct("instagram"), acct("instagram", "error")]),
  facebook: pm("facebook", "not-connected"),
  youtube: pm("youtube", "needs-app-keys"),
  x: pm("x", "connected", [acct("x")], false),
};
const mode = (auth: boolean, storage: boolean, platforms: object) => ({ auth, storage, platforms }) as unknown as WorkspaceMode;

/** Every href the pop-up would render for these options. */
const hrefs = (data: ReturnType<typeof getAddAccountOptions>) => [
  ...(data.notice?.links.map((l) => l.href) ?? []),
  ...data.options.flatMap((o) => ("href" in o.action ? [o.action.href] : [])),
];

test("the audience comes from the workspace mode", () => {
  assert.equal(accountsAudience({ auth: false, storage: false }), "setup");
  assert.equal(accountsAudience({ auth: true, storage: false }), "visitor");
  assert.equal(accountsAudience({ auth: true, storage: true }), "user");
});

test("not configured: every action off, the way forward is the Setup page", () => {
  const data = getAddAccountOptions(mode(false, false, demoPlatforms), { canSetup: true });
  assert.equal(data.audience, "setup");
  assert.equal(data.demo, true);
  assert.deepEqual(
    data.options.map((o) => o.platform),
    ["instagram", "facebook", "youtube", "x"],
  );
  assert.ok(data.options.every((o) => o.action.kind === "disabled" && o.connected === 0 && o.state === "demo"));
  assert.deepEqual(data.notice?.links, [{ href: "/setup", label: "Add your keys to go live" }]);
  assert.ok(!hrefs(data).some((h) => h.startsWith("/api/connect") || h.startsWith("/settings")));
});

test("demo visitor on a live app: sign in or join early access, never OAuth or keys", () => {
  // Even if the platforms looked connected, a visitor's pop-up holds nothing real.
  const data = getAddAccountOptions(mode(true, false, livePlatforms), { canSetup: false, xReadsOn: true });
  assert.equal(data.audience, "visitor");
  assert.equal(data.demo, true);
  assert.equal(data.connected, 0);
  assert.ok(data.options.every((o) => o.action.kind === "disabled" && o.connected === 0 && o.needsAttention === 0 && o.state === "demo"));
  assert.deepEqual(
    data.notice?.links.map((l) => l.href),
    [SIGN_IN_TO_CONNECT_HREF, EARLY_ACCESS_HREF],
  );
  assert.equal(SIGN_IN_TO_CONNECT_HREF, "/login?next=%2Faccounts");
  assert.ok(!hrefs(data).some((h) => h.startsWith("/api/connect") || h.startsWith("/setup") || h.startsWith("/settings")));
  assert.doesNotMatch(`${data.description} ${data.notice?.title} ${data.notice?.body}`, /keys|MongoDB/i);
});

test("signed-in admin: one of each live state, keys link to the Setup card", () => {
  const data = getAddAccountOptions(mode(true, true, livePlatforms), { xReadsOn: false, canSetup: true });
  assert.equal(data.audience, "user");
  assert.equal(data.demo, false);
  assert.equal(data.notice, null);
  const [ig, fb, yt, x] = data.options;
  assert.deepEqual(ig.action, { kind: "add", label: "Add another", href: "/api/connect/instagram?add=1", manageHref: "/accounts#instagram" });
  assert.equal(ig.connected, 2);
  assert.equal(ig.needsAttention, 1);
  assert.deepEqual(fb.action, { kind: "connect", label: "Connect", href: "/api/connect/facebook" });
  assert.equal(fb.title, "Facebook Pages");
  assert.deepEqual(yt.action, { kind: "keys", label: "Add YouTube keys", href: setupHref("youtube") });
  assert.equal(yt.action.kind === "keys" && yt.action.href, "/setup#youtube");
  assert.match(x.note ?? "", /Posting is live/);
  assert.ok(x.features.some((f) => f.paid));
  assert.equal(data.connected, 3);
  assert.match(data.description, /^3 accounts connected/);
  // Serializable for the client component.
  assert.deepEqual(JSON.parse(JSON.stringify(data)), data);
});

test("signed-in member: missing keys say 'not available yet' instead of linking to Setup", () => {
  const data = getAddAccountOptions(mode(true, true, livePlatforms), { xReadsOn: false });
  const yt = data.options.find((o) => o.platform === "youtube")!;
  assert.deepEqual(yt.action, { kind: "disabled", label: "Connect" });
  assert.match(yt.note ?? "", /isn't available on this app yet/);
  assert.equal(yt.state, "needs-app-keys");
  assert.ok(!hrefs(data).some((h) => h.startsWith("/setup") || h.startsWith("/settings")));
  // Everything else is the same as for an admin.
  assert.equal(data.options.find((o) => o.platform === "facebook")!.action.kind, "connect");
});

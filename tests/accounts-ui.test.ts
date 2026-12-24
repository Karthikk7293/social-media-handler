import { test } from "node:test";
import assert from "node:assert/strict";
import { getAddAccountOptions } from "../lib/accounts-ui.ts";
import type { WorkspaceMode } from "../lib/types.ts";

test("add-account options for the demo workspace and each live state", () => {

  const acct = (platform: string, status = "active") => ({ id: `${platform}:1`, platform, externalId: "1", name: "A", handle: null, avatarUrl: null, connectedAt: "", lastSyncedAt: null, status, lastError: null });
  const pm = (platform: string, state: string, accounts: unknown[] = [], liveData = true) => ({ platform, state, liveData, livePublishing: true, reason: "", accounts, displayAccounts: accounts });

  // Demo workspace: every action disabled, no counts.
  const demo = getAddAccountOptions({ storage: false, platforms: { instagram: pm("instagram", "demo"), facebook: pm("facebook", "demo"), youtube: pm("youtube", "demo"), x: pm("x", "demo") } } as unknown as WorkspaceMode);
  assert.equal(demo.demo, true);
  assert.deepEqual(demo.options.map((o) => o.platform), ["instagram", "facebook", "youtube", "x"]);
  assert.ok(demo.options.every((o) => o.action.kind === "disabled" && o.connected === 0 && o.state === "demo"));

  // Live: one of each state.
  const live = getAddAccountOptions(
    {
      storage: true,
      platforms: {
        instagram: pm("instagram", "connected", [acct("instagram"), acct("instagram", "error")]),
        facebook: pm("facebook", "not-connected"),
        youtube: pm("youtube", "needs-app-keys"),
        x: pm("x", "connected", [acct("x")], false),
      },
    } as unknown as WorkspaceMode,
    { xReadsOn: false },
  );
  const [ig, fb, yt, x] = live.options;
  assert.deepEqual(ig.action, { kind: "add", label: "Add another", href: "/api/connect/instagram?add=1", manageHref: "/accounts#instagram" });
  assert.equal(ig.connected, 2);
  assert.equal(ig.needsAttention, 1);
  assert.deepEqual(fb.action, { kind: "connect", label: "Connect", href: "/api/connect/facebook" });
  assert.equal(fb.title, "Facebook Pages");
  assert.deepEqual(yt.action, { kind: "keys", label: "Add YouTube keys", href: "/settings#youtube" });
  assert.match(x.note ?? "", /Posting is live/);
  assert.ok(x.features.some((f) => f.paid));
  assert.equal(live.connected, 3);
  // Serializable for the client component.
  assert.deepEqual(JSON.parse(JSON.stringify(live)), live);
  console.log("accounts-ui checks passed");
});

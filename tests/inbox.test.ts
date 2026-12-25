import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEMO_ACCOUNT_LIST } from "../server/demo/workspace.ts";
import { demoInboxItems, demoInboxItemsFor } from "../server/demo/inbox.ts";
import { WorkspaceCache } from "../lib/inbox/cache.ts";
import { safeHttpsUrl, scrubErrorText } from "../lib/inbox/safe-text.ts";
import {
  ACCOUNT_ID_PATTERN,
  DEFAULT_FILTER,
  INBOX_ID_PATTERN,
  REPLY_TARGET_PATTERN,
  SIGN_IN_TO_INBOX,
  filterInbox,
  idsOnAccounts,
  inboxFixHref,
  isFilterActive,
  mayReplyFrom,
  lastIncomingAt,
  lastWordIsOurs,
  matchesSearch,
  parseInboxId,
  replyLimit,
  resolveRead,
  sortNewestFirst,
  summaryFixHref,
  unreadCounts,
  updateFilter,
  type InboxFilter,
} from "../lib/inbox/filter.ts";
import { countChars } from "../lib/platforms/meta.ts";
import type { InboxItem, Platform } from "../lib/types.ts";

const NOW = new Date("2026-12-23T12:00:00.000Z");
const DAY_MS = 86_400_000;

function item(overrides: Partial<InboxItem> & Pick<InboxItem, "id">): InboxItem {
  const platform = (overrides.id.split(":")[0] as Platform) ?? "instagram";
  return {
    platform,
    accountId: `${platform}:acct-1`,
    kind: "comment",
    authorName: "Someone",
    authorHandle: null,
    authorAvatarUrl: null,
    text: "hello",
    createdAt: NOW.toISOString(),
    contextTitle: null,
    contextUrl: null,
    replyTarget: "t1",
    read: false,
    replies: [],
    ...overrides,
  };
}

const filter = (patch: Partial<InboxFilter>): InboxFilter => ({ ...DEFAULT_FILTER, ...patch });

describe("demo inbox", () => {
  const items = demoInboxItems(NOW);

  it("is deterministic for the same now", () => {
    assert.deepEqual(demoInboxItems(NOW), items);
  });

  it("keeps ids and content stable when now moves, shifting only times", () => {
    const later = demoInboxItems(new Date(NOW.getTime() + 3 * DAY_MS));
    assert.deepEqual(
      later.map((i) => [i.id, i.text, i.read]),
      items.map((i) => [i.id, i.text, i.read]),
    );
    assert.equal(Date.parse(later[0].createdAt) - Date.parse(items[0].createdAt), 3 * DAY_MS);
  });

  it("has about thirty items with unique, valid ids", () => {
    assert.ok(items.length >= 25 && items.length <= 35, `got ${items.length}`);
    assert.equal(new Set(items.map((i) => i.id)).size, items.length);
    for (const i of items) {
      assert.match(i.id, INBOX_ID_PATTERN);
      assert.match(i.replyTarget, REPLY_TARGET_PATTERN);
      assert.deepEqual(parseInboxId(i.id)?.platform, i.platform);
      assert.ok(i.authorName.length > 0);
      assert.ok(i.text.length > 0);
      assert.equal(i.contextUrl, null, "demo items never link out");
      assert.equal(i.authorAvatarUrl, null);
    }
  });

  it("covers every platform with the kinds that platform has", () => {
    const kinds = (p: Platform) => new Set(items.filter((i) => i.platform === p).map((i) => i.kind));
    assert.deepEqual([...kinds("instagram")].sort(), ["comment", "message"]);
    assert.deepEqual([...kinds("facebook")].sort(), ["comment", "message"]);
    assert.deepEqual([...kinds("youtube")], ["comment"]);
    assert.deepEqual([...kinds("x")], ["mention"]);
  });

  it("dates everything in the last 10 days, newest first, replies after the item", () => {
    const tenDaysAgo = NOW.getTime() - 10 * DAY_MS;
    for (const i of items) {
      const created = Date.parse(i.createdAt);
      assert.ok(created <= NOW.getTime() && created >= tenDaysAgo, `${i.id} out of range`);
      let previous = created;
      for (const r of i.replies) {
        const at = Date.parse(r.createdAt);
        assert.ok(at >= previous && at <= NOW.getTime(), `${i.id} reply out of order`);
        previous = at;
      }
    }
    assert.deepEqual(items, sortNewestFirst(items));
  });

  it("mixes read and unread, answered and unanswered, comments with post context", () => {
    const unread = items.filter((i) => !i.read).length;
    assert.ok(unread >= 8 && unread <= items.length - 8, `unread ${unread}`);
    assert.ok(items.some((i) => i.replies.some((r) => r.fromUs)));
    assert.ok(items.some((i) => i.replies.some((r) => !r.fromUs)), "some threads continue after our reply");
    for (const i of items) {
      if (i.kind === "comment") assert.ok(i.contextTitle, `${i.id} should say which post it's on`);
      if (i.kind === "message") assert.equal(i.contextTitle, null);
    }
  });

  it("keeps the brand's own replies within each platform's reply limit", () => {
    for (const i of items) {
      for (const r of i.replies.filter((reply) => reply.fromUs)) {
        assert.ok(countChars(i.platform, r.text) <= replyLimit(i.platform, i.kind));
      }
    }
  });

  it("ties every item to a demo account of its platform, and uses both Instagram accounts", () => {
    const accounts = new Map(DEMO_ACCOUNT_LIST.map((a) => [a.id, a]));
    for (const i of items) {
      assert.match(i.accountId, ACCOUNT_ID_PATTERN);
      assert.equal(accounts.get(i.accountId)?.platform, i.platform, `${i.id} has account ${i.accountId}`);
      for (const r of i.replies.filter((reply) => reply.fromUs)) assert.equal(r.authorName, accounts.get(i.accountId)?.name);
    }
    const used = new Set(items.map((i) => i.accountId));
    for (const account of DEMO_ACCOUNT_LIST) assert.ok(used.has(account.id), `${account.id} has no items`);
    const workshops = items.filter((i) => i.accountId === "instagram:demo-leaflab");
    assert.ok(workshops.some((i) => i.kind === "comment") && workshops.some((i) => i.kind === "message"));
    assert.ok(workshops.some((i) => !i.read));
  });

  it("can be limited to some platforms", () => {
    const some = demoInboxItemsFor(["youtube", "x"], NOW);
    assert.ok(some.length > 0);
    assert.ok(some.every((i) => i.platform === "youtube" || i.platform === "x"));
    assert.equal(demoInboxItemsFor([], NOW).length, 0);
  });
});

describe("ids", () => {
  it("parses valid ids and rejects anything else", () => {
    assert.deepEqual(parseInboxId("instagram:17890_123"), { platform: "instagram", externalId: "17890_123" });
    assert.deepEqual(parseInboxId("x:1:2"), { platform: "x", externalId: "1:2" });
    for (const bad of ["", "tiktok:1", "instagram:", "instagram:a b", "x:<script>", `youtube:${"a".repeat(201)}`, "instagram"]) {
      assert.equal(parseInboxId(bad), null, bad);
    }
  });
});

describe("filterInbox", () => {
  const items = demoInboxItems(NOW);

  it("returns everything with the default filter", () => {
    assert.equal(filterInbox(items, DEFAULT_FILTER).length, items.length);
    assert.equal(isFilterActive(DEFAULT_FILTER), false);
  });

  it("filters by platform and kind", () => {
    const ig = filterInbox(items, filter({ platform: "instagram" }));
    assert.ok(ig.length > 0 && ig.every((i) => i.platform === "instagram"));
    const igMessages = filterInbox(items, filter({ platform: "instagram", kind: "message" }));
    assert.ok(igMessages.length > 0 && igMessages.every((i) => i.platform === "instagram" && i.kind === "message"));
    assert.equal(filterInbox(items, filter({ platform: "youtube", kind: "message" })).length, 0);
    assert.ok(isFilterActive(filter({ kind: "mention" })));
  });

  it("filters by account", () => {
    const workshops = filterInbox(items, filter({ account: "instagram:demo-leaflab" }));
    assert.ok(workshops.length > 0 && workshops.every((i) => i.accountId === "instagram:demo-leaflab"));
    const shop = filterInbox(items, filter({ platform: "instagram", account: "instagram:demo-lumenandleaf" }));
    assert.ok(shop.length > 0 && shop.every((i) => i.accountId === "instagram:demo-lumenandleaf"));
    assert.equal(workshops.length + shop.length, filterInbox(items, filter({ platform: "instagram" })).length);
    assert.ok(isFilterActive(filter({ account: "x:demo-lumenandleaf" })));
  });

  it("keeps platform and account filters consistent", () => {
    const igAccount = filter({ platform: "instagram", account: "instagram:demo-leaflab" });
    assert.deepEqual(updateFilter(igAccount, { platform: "facebook" }), filter({ platform: "facebook", account: "all" }));
    assert.deepEqual(updateFilter(igAccount, { platform: "instagram" }), igAccount);
    assert.deepEqual(updateFilter(filter({ platform: "youtube" }), { account: "instagram:demo-leaflab" }), filter({ account: "instagram:demo-leaflab" }));
    assert.deepEqual(updateFilter(filter({}), { account: "x:demo-lumenandleaf" }), filter({ account: "x:demo-lumenandleaf" }));
    assert.deepEqual(updateFilter(igAccount, { query: "pot" }), { ...igAccount, query: "pot" });
  });

  it("shows only unread items, keeping ones the caller asks to keep", () => {
    const unread = filterInbox(items, filter({ unreadOnly: true }));
    assert.ok(unread.length > 0 && unread.every((i) => !i.read));
    const readOne = items.find((i) => i.read)!;
    const kept = filterInbox(items, filter({ unreadOnly: true }), { keepIds: [readOne.id] });
    assert.equal(kept.length, unread.length + 1);
    assert.ok(kept.some((i) => i.id === readOne.id));
  });

  it("searches author, handle, text, post title and replies, ignoring case, accents and @", () => {
    const list = [
      item({ id: "instagram:1", authorName: "Zoë Hart", text: "Is the code working?" }),
      item({ id: "instagram:2", authorHandle: "maya.grows", text: "Pot size?" }),
      item({ id: "facebook:3", contextTitle: "Holiday shipping update", text: "Still nothing" }),
      item({ id: "x:4", text: "hi", replies: [{ authorName: "Us", text: "Try a ZZ plant", createdAt: NOW.toISOString(), fromUs: true }] }),
    ];
    const ids = (q: string) => filterInbox(list, filter({ query: q })).map((i) => i.id);
    assert.deepEqual(ids("zoe"), ["instagram:1"]);
    assert.deepEqual(ids("@MAYA"), ["instagram:2"]);
    assert.deepEqual(ids("holiday shipping"), ["facebook:3"]);
    assert.deepEqual(ids("zz plant"), ["x:4"]);
    assert.deepEqual(ids("pot nothing"), [], "every word must match");
    assert.deepEqual(ids("   "), list.map((i) => i.id));
    assert.equal(matchesSearch(list[0], "CODE"), true);
  });

  it("combines filters", () => {
    const result = filterInbox(items, filter({ platform: "facebook", unreadOnly: true, query: "order" }));
    assert.ok(result.length > 0);
    assert.ok(result.every((i) => i.platform === "facebook" && !i.read && /order/i.test(i.text)));
  });
});

describe("sortNewestFirst", () => {
  it("orders by time, newest first, without touching the input", () => {
    const input = [
      item({ id: "x:a", createdAt: "2026-12-20T00:00:00.000Z" }),
      item({ id: "x:b", createdAt: "2026-12-22T00:00:00.000Z" }),
      item({ id: "x:c", createdAt: "2026-12-21T00:00:00.000Z" }),
    ];
    const copy = structuredClone(input);
    assert.deepEqual(sortNewestFirst(input).map((i) => i.id), ["x:b", "x:c", "x:a"]);
    assert.deepEqual(input, copy);
  });

  it("breaks ties by id so the order is stable", () => {
    const at = "2026-12-22T00:00:00.000Z";
    const input = [item({ id: "x:b", createdAt: at }), item({ id: "x:a", createdAt: at })];
    assert.deepEqual(sortNewestFirst(input).map((i) => i.id), ["x:a", "x:b"]);
  });
});

describe("unreadCounts", () => {
  it("counts unread per platform and in total", () => {
    const counts = unreadCounts([
      item({ id: "instagram:1" }),
      item({ id: "instagram:2", accountId: "instagram:acct-2" }),
      item({ id: "instagram:3", read: true }),
      item({ id: "x:4" }),
    ]);
    assert.deepEqual(counts, {
      total: 3,
      byPlatform: { instagram: 2, facebook: 0, youtube: 0, x: 1 },
      byAccount: { "instagram:acct-1": 1, "instagram:acct-2": 1, "x:acct-1": 1 },
    });
  });

  it("agrees with the demo data", () => {
    const items = demoInboxItems(NOW);
    const counts = unreadCounts(items);
    assert.equal(counts.total, items.filter((i) => !i.read).length);
    assert.equal(
      Object.values(counts.byPlatform).reduce((a, b) => a + b, 0),
      counts.total,
    );
    assert.ok(Object.values(counts.byPlatform).every((n) => n > 0), "every platform has something unread");
    assert.equal(
      Object.values(counts.byAccount).reduce((a, b) => a + b, 0),
      counts.total,
    );
    assert.ok((counts.byAccount["instagram:demo-leaflab"] ?? 0) > 0);
  });

  it("is all zeros for an empty inbox", () => {
    assert.deepEqual(unreadCounts([]), { total: 0, byPlatform: { instagram: 0, facebook: 0, youtube: 0, x: 0 }, byAccount: {} });
  });
});

describe("reply limits", () => {
  it("uses each platform's reply limit", () => {
    assert.equal(replyLimit("x", "mention"), 280);
    assert.equal(replyLimit("instagram", "comment"), 2200);
    assert.equal(replyLimit("instagram", "message"), 1000);
    assert.equal(replyLimit("facebook", "message"), 2000);
    assert.equal(replyLimit("facebook", "comment"), 8000);
    assert.equal(replyLimit("youtube", "comment"), 10000);
  });
});

describe("read state", () => {
  const base = item({
    id: "instagram:m1",
    kind: "message",
    createdAt: "2026-12-20T10:00:00.000Z",
    replies: [
      { authorName: "Us", text: "Hi!", createdAt: "2026-12-20T11:00:00.000Z", fromUs: true },
      { authorName: "Them", text: "Thanks", createdAt: "2026-12-20T12:00:00.000Z", fromUs: false },
    ],
  });

  it("knows when they last wrote and who had the last word", () => {
    assert.equal(lastIncomingAt(base), "2026-12-20T12:00:00.000Z");
    assert.equal(lastWordIsOurs(base), false);
    assert.equal(lastWordIsOurs({ ...base, replies: base.replies.slice(0, 1) }), true);
  });

  it("defaults to unread unless we already answered", () => {
    assert.equal(resolveRead(base, null), false);
    assert.equal(resolveRead({ ...base, replies: base.replies.slice(0, 1) }, undefined), true);
  });

  it("honours saved state, and turns unread again when they write after it was read", () => {
    assert.equal(resolveRead(base, { read: false, readAt: null }), false);
    assert.equal(resolveRead(base, { read: true, readAt: null }), true);
    assert.equal(resolveRead(base, { read: true, readAt: new Date("2026-12-20T13:00:00.000Z") }), true);
    assert.equal(resolveRead(base, { read: true, readAt: "2026-12-20T11:30:00.000Z" }), false);
  });
});

describe("ownership", () => {
  const accounts = ["instagram:shop", "instagram:classes", "youtube:channel"];

  it("keeps only ids of platforms the workspace has live accounts on, once each", () => {
    assert.deepEqual(
      idsOnAccounts(["instagram:c1", "youtube:c2", "facebook:c3", "x:4", "instagram:c1", "nonsense", "instagram:a b"], accounts),
      ["instagram:c1", "youtube:c2"],
    );
    assert.deepEqual(idsOnAccounts(["instagram:c1"], []), []);
    assert.deepEqual(idsOnAccounts([], accounts), []);
  });

  it("replies only from one of the workspace's accounts, on the item's platform", () => {
    assert.equal(mayReplyFrom("instagram:c1", "instagram:classes", accounts), true);
    assert.equal(mayReplyFrom("instagram:c1", "instagram:someone-else", accounts), false);
    assert.equal(mayReplyFrom("instagram:c1", "youtube:channel", accounts), false);
    assert.equal(mayReplyFrom("x:1", "x:1", accounts), false);
    assert.equal(mayReplyFrom("not an id", "instagram:shop", accounts), false);
  });
});

describe("fix links", () => {
  it("sends a demo visitor to sign in, and the unconfigured demo to Setup", () => {
    assert.equal(SIGN_IN_TO_INBOX, "/login?next=%2Finbox");
    for (const state of ["demo", "needs-app-keys", "not-connected", "connected"] as const) {
      assert.equal(inboxFixHref(state, { kind: "demo", reason: "visitor" }), SIGN_IN_TO_INBOX);
      assert.equal(inboxFixHref(state, { kind: "demo", reason: "setup" }), "/setup");
    }
  });

  it("sends users to Accounts, and only admins to Setup for missing app keys", () => {
    const admin = { kind: "user", admin: true } as const;
    const member = { kind: "user", admin: false } as const;
    assert.equal(inboxFixHref("not-connected", admin), "/accounts");
    assert.equal(inboxFixHref("connected", member), "/accounts");
    assert.equal(inboxFixHref("needs-app-keys", admin), "/setup");
    assert.equal(inboxFixHref("needs-app-keys", member), "/accounts");
  });

  it("picks one link for the header badge from the demo platforms", () => {
    assert.equal(summaryFixHref([{ live: false, fixHref: "/accounts" }, { live: true, fixHref: "/setup" }]), "/accounts");
    assert.equal(summaryFixHref([{ live: false, fixHref: "/accounts" }, { live: false, fixHref: "/setup" }]), "/setup");
    assert.equal(summaryFixHref([{ live: false, fixHref: SIGN_IN_TO_INBOX }]), SIGN_IN_TO_INBOX);
    assert.equal(summaryFixHref([]), "/accounts");
  });
});

describe("WorkspaceCache", () => {
  it("keeps each workspace's entries apart, even for the same account id", () => {
    const cache = new WorkspaceCache<string>(10);
    cache.set("ws-a", "instagram:1", "a's items", 1);
    cache.set("ws-b", "instagram:1", "b's items", 2);
    assert.deepEqual(cache.get("ws-a", "instagram:1"), { at: 1, value: "a's items" });
    assert.deepEqual(cache.get("ws-b", "instagram:1"), { at: 2, value: "b's items" });
    assert.equal(cache.get("ws-c", "instagram:1"), undefined);
    // Ids that join to the same string still can't reach another workspace's entry.
    cache.set("ws", "a\nb", "ws's items");
    assert.equal(cache.get("ws\na", "b"), undefined);
  });

  it("clears one account, or one workspace, without touching others", () => {
    const cache = new WorkspaceCache<number>(10);
    cache.set("ws-a", "instagram:1", 1);
    cache.set("ws-a", "x:2", 2);
    cache.set("ws-b", "instagram:1", 3);
    cache.delete("ws-a", "instagram:1");
    assert.equal(cache.get("ws-a", "instagram:1"), undefined);
    assert.equal(cache.get("ws-b", "instagram:1")?.value, 3);
    cache.clearWorkspace("ws-a");
    assert.equal(cache.get("ws-a", "x:2"), undefined);
    assert.equal(cache.get("ws-b", "instagram:1")?.value, 3);
    assert.equal(cache.size, 1);
  });

  it("can keep some of a workspace's entries when clearing it", () => {
    const cache = new WorkspaceCache<string>(10);
    cache.set("ws-a", "instagram:1", "ig", 100);
    cache.set("ws-a", "x:2", "x", 100);
    cache.clearWorkspace("ws-a", (key) => key.startsWith("x:"));
    assert.equal(cache.get("ws-a", "instagram:1"), undefined);
    assert.equal(cache.get("ws-a", "x:2")?.value, "x");
  });

  it("holds at most maxEntries, dropping the least recently written", () => {
    const cache = new WorkspaceCache<number>(2);
    cache.set("ws-a", "k1", 1);
    cache.set("ws-b", "k2", 2);
    cache.set("ws-a", "k1", 11); // rewritten: now the newest
    cache.set("ws-c", "k3", 3);
    assert.equal(cache.size, 2);
    assert.equal(cache.get("ws-b", "k2"), undefined);
    assert.equal(cache.get("ws-a", "k1")?.value, 11);
    assert.equal(cache.get("ws-c", "k3")?.value, 3);
  });
});

describe("safe text", () => {
  it("hides tokens in platform error text", () => {
    const shown = scrubErrorText(
      "Invalid OAuth access token. GET /me?access_token=EAABsecretsecret123&fields=id Authorization: Bearer abc.def-ghi",
      "fallback",
    );
    assert.ok(!shown.includes("EAABsecret"), shown);
    assert.ok(!shown.includes("abc.def-ghi"), shown);
    assert.match(shown, /access_token=\[hidden\]/);
    assert.match(shown, /Bearer \[hidden\]/);
    for (const token of ["EAAGm0PX4ZCpsBAKZCZBZAqvZBZCm0ZD", "IGQWRPa1ZAdE9xbmVqZA1Zxyz", "ya29.a0AfH6SMBx-secret", "x".repeat(48)]) {
      assert.ok(!scrubErrorText(`token was ${token} here`, "f").includes(token), token);
    }
  });

  it("drops a raw response body, keeps it short, and falls back when nothing is left", () => {
    assert.equal(scrubErrorText('Request failed {"error":{"message":"secret stuff","fbtrace_id":"A1"}}', "f"), "Request failed");
    assert.equal(scrubErrorText('[{"code":1}]', "Something went wrong."), "Something went wrong.");
    assert.equal(scrubErrorText("   ", "Something went wrong."), "Something went wrong.");
    const long = scrubErrorText("word ".repeat(200), "f");
    assert.ok(long.length <= 240 && long.endsWith("…"));
    assert.equal(scrubErrorText("(#10) This message is sent outside of allowed window.", "f"), "(#10) This message is sent outside of allowed window.");
  });

  it("only lets https links through", () => {
    assert.equal(safeHttpsUrl("https://www.instagram.com/p/abc/"), "https://www.instagram.com/p/abc/");
    for (const bad of ["http://example.com/", "javascript:alert(1)", "data:text/html,hi", "//example.com", "", 42, null, `https://e.com/${"a".repeat(2001)}`]) {
      assert.equal(safeHttpsUrl(bad), null, String(bad));
    }
  });
});

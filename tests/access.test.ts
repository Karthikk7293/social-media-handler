import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, test } from "node:test";
import { can, maySignIn, resolveViewer, roleFor, type ResolveInput, type UserRecord, type Viewer } from "../server/auth/access.ts";
import { emailList, isLiveConfigured, strongAuthSecret } from "../server/auth/requirements.ts";
import { cookieNames } from "../server/auth/token.ts";

const lists = { adminEmails: ["owner@example.com"], allowedEmails: ["friend@example.com"] };

const user: UserRecord = {
  _id: "u-1",
  email: "friend@example.com",
  name: "Friend",
  picture: null,
  workspaceId: "w-1",
  status: "active",
  sessionVersion: 2,
};
const claims = { userId: "u-1", email: "friend@example.com", name: "Friend", picture: null, version: 2 };

function input(overrides: Partial<ResolveInput> = {}): ResolveInput {
  return { live: true, claims, user, demoCookie: false, lists, ...overrides };
}

describe("who is calling", () => {
  test("before the app is configured everyone gets the demo, sessions ignored", () => {
    assert.deepEqual(resolveViewer(input({ live: false })), { kind: "demo", reason: "setup" });
  });

  test("a valid session for an active, allowed user is that user in their own workspace", () => {
    const viewer = resolveViewer(input());
    assert.equal(viewer?.kind, "user");
    assert.equal(viewer?.kind === "user" && viewer.workspaceId, "w-1");
    assert.equal(viewer?.kind === "user" && viewer.role, "member");
  });

  test("admins get the admin role", () => {
    const viewer = resolveViewer(
      input({
        claims: { ...claims, email: "owner@example.com" },
        user: { ...user, email: "owner@example.com" },
      }),
    );
    assert.equal(viewer?.kind === "user" && viewer.role, "admin");
  });

  test("no session and no demo cookie is nobody (sent to /login)", () => {
    assert.equal(resolveViewer(input({ claims: null, user: null })), null);
  });

  test("the demo cookie gives a read-only demo viewer when signed out", () => {
    assert.deepEqual(resolveViewer(input({ claims: null, user: null, demoCookie: true })), { kind: "demo", reason: "visitor" });
  });

  for (const [why, change] of [
    ["the user record is gone", { user: null }],
    ["the account is disabled", { user: { ...user, status: "disabled" as const } }],
    ["they signed out everywhere (old session version)", { user: { ...user, sessionVersion: 3 } }],
    ["the email was removed from the access lists", { lists: { adminEmails: ["owner@example.com"], allowedEmails: [] } }],
    ["the cookie belongs to another user id", { claims: { ...claims, userId: "u-2" } }],
    ["the cookie's email doesn't match the record", { claims: { ...claims, email: "someone@example.com" } }],
  ] as const) {
    test(`a session stops counting when ${why}`, () => {
      assert.equal(resolveViewer(input(change as Partial<ResolveInput>)), null);
    });
  }

  test("a dead session falls back to the demo only if the visitor chose it", () => {
    assert.deepEqual(resolveViewer(input({ user: null, demoCookie: true })), { kind: "demo", reason: "visitor" });
  });
});

describe("what each viewer may do", () => {
  const member: Viewer = { kind: "user", userId: "u-1", email: "a@x.com", name: null, picture: null, role: "member", workspaceId: "w" };
  const admin: Viewer = { ...member, role: "admin" };
  const visitor: Viewer = { kind: "demo", reason: "visitor" };
  const setup: Viewer = { kind: "demo", reason: "setup" };

  test("everyone can read their workspace (demo viewers see sample data)", () => {
    for (const v of [member, admin, visitor, setup]) assert.equal(can(v, "workspace:read"), true);
  });

  test("only signed-in users write", () => {
    assert.equal(can(member, "workspace:write"), true);
    assert.equal(can(visitor, "workspace:write"), false);
    assert.equal(can(setup, "workspace:write"), false);
  });

  test("Setup: admins once live; everyone before the app is configured", () => {
    assert.equal(can(admin, "setup:view"), true);
    assert.equal(can(member, "setup:view"), false);
    assert.equal(can(visitor, "setup:view"), false);
    assert.equal(can(setup, "setup:view"), true);
  });

  test("the sign-up list (other people's emails) is admin-only", () => {
    assert.equal(can(admin, "signups:view"), true);
    for (const v of [member, visitor, setup]) assert.equal(can(v, "signups:view"), false);
  });
});

describe("access lists", () => {
  test("admins and allowed emails may sign in, case-insensitively", () => {
    assert.equal(maySignIn("Owner@Example.com", lists), true);
    assert.equal(maySignIn("friend@example.com", lists), true);
    assert.equal(maySignIn("stranger@example.com", lists), false);
    assert.equal(roleFor("OWNER@example.com", lists), "admin");
    assert.equal(roleFor("friend@example.com", lists), "member");
  });

  test("email lists are trimmed and lower-cased", () => {
    assert.deepEqual(emailList(" A@x.com, ,b@Y.com "), ["a@x.com", "b@y.com"]);
  });
});

describe("live configuration (shared by proxy.ts and the server)", () => {
  const full = {
    AUTH_SECRET: randomBytes(32).toString("base64"),
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
    ADMIN_EMAILS: "owner@example.com",
    MONGODB_URI: "mongodb+srv://example",
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  };

  test("all six settings make the app live", () => {
    assert.equal(isLiveConfigured(full), true);
  });

  for (const name of Object.keys(full)) {
    test(`missing ${name} keeps the app in demo`, () => {
      assert.equal(isLiveConfigured({ ...full, [name]: "" }), false);
    });
  }

  test("a short AUTH_SECRET or a malformed encryption key doesn't count", () => {
    assert.equal(strongAuthSecret("short"), false);
    assert.equal(isLiveConfigured({ ...full, AUTH_SECRET: "too-short" }), false);
    assert.equal(isLiveConfigured({ ...full, TOKEN_ENCRYPTION_KEY: "not-a-key" }), false);
  });
});

test("production cookies use the __Host- prefix so sibling subdomains can't set them", () => {
  assert.deepEqual(cookieNames(true), { session: "__Host-smh_session", oauth: "__Host-smh_oauth", demo: "__Host-smh_demo" });
  assert.equal(cookieNames(false).session, "smh_session");
});

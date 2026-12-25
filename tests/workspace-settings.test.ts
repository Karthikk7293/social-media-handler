import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { WORKSPACE_NAME_MAX, deletionConfirmed, parseWorkspaceName } from "../lib/workspace-settings.ts";

describe("workspace name", () => {
  test("trims, collapses whitespace and drops control characters", () => {
    assert.deepEqual(parseWorkspaceName("  Lumen \t &\n Leaf\u0007 "), { ok: true, name: "Lumen & Leaf" });
  });

  test("rejects empty, too long and non-string input", () => {
    assert.equal(parseWorkspaceName("   ").ok, false);
    assert.equal(parseWorkspaceName("x".repeat(WORKSPACE_NAME_MAX + 1)).ok, false);
    assert.equal(parseWorkspaceName(null).ok, false);
    assert.equal(parseWorkspaceName(42).ok, false);
    assert.deepEqual(parseWorkspaceName("x".repeat(WORKSPACE_NAME_MAX)), { ok: true, name: "x".repeat(WORKSPACE_NAME_MAX) });
  });

  test("errors are messages a person can act on", () => {
    const result = parseWorkspaceName("");
    assert.ok(!result.ok && /name/i.test(result.error));
  });
});

describe("delete confirmation", () => {
  const email = "owner@example.com";

  test("matches the account email, ignoring case and surrounding spaces", () => {
    assert.equal(deletionConfirmed("owner@example.com", email), true);
    assert.equal(deletionConfirmed("  Owner@Example.COM ", email), true);
  });

  test("anything else is refused", () => {
    assert.equal(deletionConfirmed("", email), false);
    assert.equal(deletionConfirmed("owner@example.co", email), false);
    assert.equal(deletionConfirmed("other@example.com", email), false);
    assert.equal(deletionConfirmed(null, email), false);
    assert.equal(deletionConfirmed(undefined, ""), false, "an empty email never confirms");
    assert.equal(deletionConfirmed("x".repeat(400), "x".repeat(400)), false, "oversized input is refused");
  });
});

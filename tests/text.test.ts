import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeEmail, normalizeText } from "../lib/text.ts";

test("normalizeText drops control characters and collapses whitespace", () => {
  assert.equal(normalizeText("  Ada \n\t Lovelace\u0000 "), "Ada Lovelace");
  assert.equal(normalizeText("   "), "");
});

test("normalizeEmail trims and lower-cases", () => {
  assert.equal(normalizeEmail("  Ada@Example.COM "), "ada@example.com");
});

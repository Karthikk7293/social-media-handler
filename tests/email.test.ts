import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { emailIdempotencyKey, RESEND_EMAILS_URL, sendEmail, type FetchLike, type ResendConfig } from "../server/email/resend.ts";
import {
  appLink,
  APP_NAME,
  escapeHtml,
  existingAccountMessage,
  passwordChangedMessage,
  resetPasswordMessage,
  verifyEmailMessage,
  type EmailContent,
} from "../server/email/templates.ts";

const BASE = "https://app.example.com";
const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

function assertPlainSafeEmail(email: EmailContent) {
  assert.ok(email.subject.includes(APP_NAME));
  assert.ok(email.html.startsWith("<!doctype html>"));
  assert.ok(!/<img|<script|<iframe/i.test(email.html), "no images, scripts or frames");
  assert.ok(!/[<>]/.test(email.text), "the text part has no markup");
  assert.ok(email.text.includes(APP_NAME));
}

describe("email templates", () => {
  test("confirm-email: an absolute link with the token, in both parts, valid for 24 hours", () => {
    const email = verifyEmailMessage({ baseUrl: BASE, token: TOKEN });
    const link = `${BASE}/verify-email?token=${TOKEN}`;
    assertPlainSafeEmail(email);
    assert.ok(email.text.includes(link));
    assert.ok(email.html.includes(`href="${link}"`));
    assert.match(email.text, /24 hours/);
    assert.match(email.text, /password you chose when you signed up/);
  });

  test("reset-password: its own path, valid for 1 hour", () => {
    const email = resetPasswordMessage({ baseUrl: `${BASE}/ignored/path`, token: TOKEN });
    assertPlainSafeEmail(email);
    assert.ok(email.text.includes(`${BASE}/reset-password?token=${TOKEN}`));
    assert.match(email.text, /1 hour\b/);
    assert.match(email.text, /ignore this email/);
  });

  test("every interpolated value is escaped in the HTML", () => {
    const hostile = 'x"><script>alert(1)</script>@example.com';
    const email = verifyEmailMessage({ baseUrl: BASE, token: 'a&b<c>"d', supportEmail: hostile });
    assert.ok(!email.html.includes("<script>"));
    assert.ok(email.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
    assert.ok(!email.html.includes('token=a&b'), "the token is URL-encoded, then HTML-escaped");
    assert.ok(email.html.includes("token=a%26b%3Cc%3E%22d"));
    assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  test("links only ever point at the app's own http(s) origin", () => {
    assert.equal(appLink("https://app.example.com/some/path?x=1", "/login"), "https://app.example.com/login");
    assert.throws(() => appLink("javascript:alert(1)", "/login"));
    assert.throws(() => appLink("not a url", "/login"));
  });

  test("support address appears only when set", () => {
    assert.ok(!verifyEmailMessage({ baseUrl: BASE, token: TOKEN }).text.includes("Questions?"));
    assert.match(verifyEmailMessage({ baseUrl: BASE, token: TOKEN, supportEmail: "help@example.com" }).text, /help@example\.com/);
  });

  test("you-already-have-an-account fits how the account signs in, and carries no token", () => {
    const google = existingAccountMessage({ baseUrl: BASE, methods: { google: true, password: false, emailVerified: true } });
    assertPlainSafeEmail(google);
    assert.match(google.text, /Continue with Google/);
    assert.ok(google.text.includes(`${BASE}/login`));
    assert.ok(!google.text.includes("forgot-password"));

    const password = existingAccountMessage({ baseUrl: BASE, methods: { google: false, password: true, emailVerified: true } });
    assert.ok(password.text.includes(`${BASE}/login`));
    assert.ok(password.text.includes(`${BASE}/forgot-password`));
    assert.ok(password.html.includes(`href="${BASE}/forgot-password"`));

    const unconfirmed = existingAccountMessage({ baseUrl: BASE, methods: { google: false, password: true, emailVerified: false } });
    assert.match(unconfirmed.text, /never confirmed/);
    assert.ok(unconfirmed.text.includes(`${BASE}/forgot-password`));

    for (const email of [google, password, unconfirmed]) {
      assert.ok(!email.text.includes("token="));
      assert.match(email.text, /nothing has changed/);
    }
  });

  test("password-changed: when, where to reset, in the time zone given", () => {
    const email = passwordChangedMessage({
      baseUrl: BASE,
      changedAt: new Date("2026-12-26T14:03:00Z"),
      timeZone: "Asia/Kolkata",
      supportEmail: "help@example.com",
    });
    assertPlainSafeEmail(email);
    assert.match(email.text, /26 December 2026/);
    assert.match(email.text, /19:33/);
    assert.match(email.text, /Asia\/Kolkata/);
    assert.ok(email.text.includes(`${BASE}/forgot-password`));
    assert.match(email.text, /reply to this email/);
    assert.match(passwordChangedMessage({ baseUrl: BASE, changedAt: new Date("2026-12-26T14:03:00Z") }).text, /14:03.*UTC/);
  });
});

describe("Resend", () => {
  const config: ResendConfig = {
    apiKey: "re_test_secret_key",
    from: "Social Media Handler <no-reply@mail.example.com>",
    replyTo: "help@example.com",
  };
  const message = { to: "person@example.com", subject: "Hello", text: "Hi", html: "<p>Hi</p>", idempotencyKey: "verify-email/abc" };

  function respond(status: number, body: unknown): FetchLike {
    return async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }

  test("posts the message with the key, a User-Agent and the idempotency key", async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fakeFetch: FetchLike = async (url, init) => {
      seen = { url, init };
      return new Response(JSON.stringify({ id: "49a3999c-0ce1-4ea6-ab68-afcd6dc2e794" }), { status: 200 });
    };
    const result = await sendEmail(config, message, { fetch: fakeFetch });
    assert.deepEqual(result, { ok: true, id: "49a3999c-0ce1-4ea6-ab68-afcd6dc2e794" });

    const request = seen as { url: string; init: RequestInit } | null;
    assert.equal(request?.url, RESEND_EMAILS_URL);
    assert.equal(request?.init.method, "POST");
    const headers = new Headers(request?.init.headers);
    assert.equal(headers.get("Authorization"), "Bearer re_test_secret_key");
    assert.equal(headers.get("Content-Type"), "application/json");
    assert.equal(headers.get("Idempotency-Key"), "verify-email/abc");
    assert.ok(headers.get("User-Agent"), "Resend refuses requests without a User-Agent");
    assert.deepEqual(JSON.parse(String(request?.init.body)), {
      from: config.from,
      to: ["person@example.com"],
      subject: "Hello",
      text: "Hi",
      html: "<p>Hi</p>",
      reply_to: "help@example.com",
    });
  });

  test("no reply_to or idempotency key when not given", async () => {
    let init: RequestInit | null = null;
    const fakeFetch: FetchLike = async (_url, i) => {
      init = i;
      return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    };
    await sendEmail({ ...config, replyTo: null }, { ...message, idempotencyKey: undefined }, { fetch: fakeFetch });
    const sent = init as RequestInit | null;
    assert.equal(new Headers(sent?.headers).get("Idempotency-Key"), null);
    assert.equal("reply_to" in JSON.parse(String(sent?.body)), false);
  });

  test("errors are classified, and never carry the API key or the recipient", async () => {
    const cases: [number, unknown, string, boolean][] = [
      [422, { statusCode: 422, name: "validation_error", message: "Invalid `to` field: person@example.com" }, "invalid_request", false],
      [401, { statusCode: 401, name: "validation_error", message: "API key re_test_secret_key is invalid" }, "auth", false],
      [403, { statusCode: 403, name: "validation_error", message: "The example.com domain is not verified." }, "invalid_request", false],
      [403, { statusCode: 403, name: "restricted_api_key", message: "This API key can only send emails" }, "auth", false],
      [429, { statusCode: 429, name: "rate_limit_exceeded", message: "Too many requests" }, "rate_limited", true],
      [429, { statusCode: 429, name: "daily_quota_exceeded", message: "Daily quota exceeded" }, "quota", false],
      [409, { statusCode: 409, name: "concurrent_idempotent_requests", message: "In progress" }, "idempotency_conflict", true],
      [409, { statusCode: 409, name: "invalid_idempotent_request", message: "Different payload" }, "idempotency_conflict", false],
      [500, { statusCode: 500, name: "application_error", message: "Oops" }, "server", true],
      [502, "<html>Bad gateway</html>", "server", true],
    ];
    for (const [status, body, error, retryable] of cases) {
      const result = await sendEmail(config, message, { fetch: respond(status, body) });
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.error, error, `${status} ${JSON.stringify(body)}`);
      assert.equal(result.retryable, retryable, `${status} ${JSON.stringify(body)}`);
      assert.equal(result.status, status);
      assert.ok(!result.message.includes("re_test_secret_key"));
      assert.ok(!result.message.includes("person@example.com"));
    }
  });

  test("timeouts and network failures are retryable results, not exceptions", async () => {
    const hanging: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    const offline: FetchLike = async () => {
      throw new TypeError("fetch failed: re_test_secret_key");
    };
    const timedOut = await sendEmail(config, message, { fetch: hanging, timeoutMs: 20 });
    assert.deepEqual(timedOut.ok ? null : [timedOut.error, timedOut.retryable], ["timeout", true]);
    const failed = await sendEmail(config, message, { fetch: offline });
    assert.deepEqual(failed.ok ? null : [failed.error, failed.retryable], ["network", true]);
    assert.ok(!failed.ok && !failed.message.includes("re_test_secret_key"));
  });

  test("bad input never reaches Resend", async () => {
    let calls = 0;
    const counting: FetchLike = async () => {
      calls++;
      return new Response("{}", { status: 200 });
    };
    const notConfigured = await sendEmail({ ...config, apiKey: "" }, message, { fetch: counting });
    assert.equal(!notConfigured.ok && notConfigured.error, "not_configured");
    for (const bad of [
      { ...message, to: "person@example.com\r\nBcc: else@example.com" },
      { ...message, to: "not-an-address" },
      { ...message, subject: "Hi\r\nBcc: else@example.com" },
      { ...message, idempotencyKey: "x".repeat(257) },
      { ...message, idempotencyKey: "has space" },
    ]) {
      const result = await sendEmail(config, bad, { fetch: counting });
      assert.equal(!result.ok && result.error, "invalid_request");
    }
    assert.equal(calls, 0);
  });

  test("idempotency keys follow Resend's <event>/<id> form, at most 256 characters", () => {
    assert.equal(emailIdempotencyKey("verify-email", "AbC_-1"), "verify-email/AbC_-1");
    assert.throws(() => emailIdempotencyKey("verify-email", "x".repeat(256)));
    assert.throws(() => emailIdempotencyKey("verify email", "x"));
  });
});

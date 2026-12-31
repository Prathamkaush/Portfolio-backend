import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createContactRouter } from "../routes/contact.js";
const enquiry = {
  name: "Test visitor",
  email: "visitor@example.test",
  message: "A project description.",
  company: "Example Agency",
  enquiry: "Agency partnership",
  service: "Backend & APIs",
  budget: "Let us discuss",
};
async function fixture(sendEmail, run) {
  const app = express();
  app.use(express.json({ limit: "20kb" }));
  app.use("/api/contact", createContactRouter({ sendEmail }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const post = (body) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  try {
    await run(post);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
test("contact validates input, preserves enquiry fields, handles provider failures and throttles attempts", async (t) => {
  process.env.RESEND_API_KEY = "test-only";
  process.env.EMAIL_TO = "owner@example.test";
  await t.test(
    "rejects malformed or oversized fields before contacting provider",
    () =>
      fixture(
        () => {
          throw Error("Provider must not be called");
        },
        async (post) => {
          for (const body of [
            {},
            { ...enquiry, email: "invalid" },
            { ...enquiry, name: "   " },
            { ...enquiry, name: "Name\nInjected" },
            { ...enquiry, message: "x".repeat(10001) },
            { ...enquiry, website: "spam.example" },
          ])
            assert.equal((await post(body)).status, 400);
        },
      ),
  );
  await t.test(
    "returns success only after provider acceptance and includes all enquiry details as plain text",
    () =>
      fixture(
        async (url, options) => {
          assert.equal(url, "https://api.resend.com/emails");
          const body = JSON.parse(options.body);
          assert.equal(body.reply_to, enquiry.email);
          assert.equal(body.html, undefined);
          for (const value of [
            enquiry.name,
            enquiry.company,
            enquiry.enquiry,
            enquiry.service,
            enquiry.budget,
            enquiry.message,
          ])
            assert.ok(body.text.includes(value));
          return { ok: true };
        },
        async (post) => {
          const res = await post(enquiry);
          assert.equal(res.status, 200);
          assert.deepEqual(await res.json(), { success: true });
        },
      ),
  );
  await t.test(
    "provider failures do not expose details or report success",
    () =>
      fixture(
        async () => ({ ok: false }),
        async (post) => {
          const res = await post(enquiry);
          assert.equal(res.status, 502);
          assert.equal((await res.json()).success, undefined);
        },
      ),
  );
  await t.test("network failures return a useful error", () =>
    fixture(
      async () => {
        throw Error("private provider diagnostics");
      },
      async (post) => {
        const res = await post(enquiry);
        assert.equal(res.status, 502);
        assert.ok(!(await res.text()).includes("private provider diagnostics"));
      },
    ),
  );
  await t.test("missing configuration returns 503", () =>
    fixture(
      () => {
        throw Error("Must not send");
      },
      async (post) => {
        delete process.env.RESEND_API_KEY;
        try {
          assert.equal((await post(enquiry)).status, 503);
        } finally {
          process.env.RESEND_API_KEY = "test-only";
        }
      },
    ),
  );
  await t.test("limits repeated submissions per IP", () =>
    fixture(
      async () => ({ ok: true }),
      async (post) => {
        for (let i = 0; i < 5; i++)
          assert.equal((await post(enquiry)).status, 200);
        assert.equal((await post(enquiry)).status, 429);
      },
    ),
  );
});

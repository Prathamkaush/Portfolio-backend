import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";
dotenv.config();
export function createContactRouter({ sendEmail = fetch } = {}) {
  const router = express.Router();
  const attempts = new Map();
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  router.post("/", async (req, res) => {
    const body = req.body || {};
    const name = text(body.name),
      email = text(body.email),
      message = text(body.message);
    const company = text(body.company),
      service = text(body.service),
      budget = text(body.budget),
      enquiry = text(body.enquiry);
    if (
      !name ||
      name.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      !message ||
      message.length > 10000 ||
      company.length > 150 ||
      [service, budget, enquiry].some((v) => v.length > 150) ||
      /[\r\n]/.test(name + email)
    )
      return res
        .status(400)
        .json({
          error: "Please provide a valid name, email and project description.",
        });
    if (text(body.website))
      return res.status(400).json({ error: "Unable to submit this enquiry." });
    const now = Date.now();
    for (const [key, value] of attempts)
      if (value.expires < now) attempts.delete(key);
    const key = req.ip;
    const entry = attempts.get(key) || {
      count: 0,
      expires: now + 15 * 60 * 1000,
    };
    if (entry.count >= 5)
      return res
        .status(429)
        .json({
          error: "Too many attempts. Please try again later or email directly.",
        });
    entry.count++;
    attempts.set(key, entry);
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_TO)
      return res
        .status(503)
        .json({
          error:
            "Enquiries are temporarily unavailable. Please use the email link.",
        });
    try {
      const response = await sendEmail("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "Portfolio <onboarding@resend.dev>",
          to: process.env.EMAIL_TO,
          reply_to: email,
          subject: `Portfolio enquiry: ${name}`,
          text: [
            `Name: ${name}`,
            `Email: ${email}`,
            `Company: ${company || "Not provided"}`,
            `Enquiry: ${enquiry || "General"}`,
            `Service: ${service || "Not specified"}`,
            `Budget: ${budget || "Not specified"}`,
            "",
            message,
          ].join("\n"),
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok)
        return res
          .status(502)
          .json({
            error:
              "Unable to deliver your enquiry. Please try again or email directly.",
          });
      return res.json({ success: true });
    } catch {
      return res
        .status(502)
        .json({
          error:
            "Unable to deliver your enquiry. Please try again or email directly.",
        });
    }
  });
  return router;
}
export default createContactRouter();

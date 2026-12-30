import { describe, expect, it, vi } from "vitest";
import { sendEmail, sendPasswordResetEmail } from "../../src/services/email.service.js";

const brevoConfig = {
  apiKey: "xkeysib-test-placeholder",
  apiUrl: "https://api.brevo.com/v3/smtp/email",
};

const sesConfig = {
  region: "ap-south-1",
  accessKeyId: "AKIATESTPLACEHOLDER",
  secretAccessKey: "secret-test-placeholder",
  sessionToken: "",
};

describe("email.service", () => {
  it("dispatches via console provider without calling fetch", async () => {
    const fetchImpl = vi.fn();
    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Test", html: "<p>Hi</p>", text: "Hi" },
      { provider: "console", from: "noreply@svit.edu.in", fetchImpl },
    );

    expect(result).toEqual({ provider: "console", id: "console-mock" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends email via Brevo HTTP API when provider is brevo", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messageId: "<brevo-msg-1>" }),
    });

    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
      {
        provider: "brevo",
        from: "SVIT Gate Pass <noreply@svit.edu.in>",
        brevo: brevoConfig,
        fetchImpl,
      },
    );

    expect(result).toEqual({ provider: "brevo", id: "<brevo-msg-1>" });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.brevo.com/v3/smtp/email",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "api-key": "xkeysib-test-placeholder",
          "Content-Type": "application/json",
        }),
      }),
    );

    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body).toEqual({
      sender: { name: "SVIT Gate Pass", email: "noreply@svit.edu.in" },
      to: [{ email: "student@svit.edu.in" }],
      subject: "Reset",
      htmlContent: "<p>Link</p>",
      textContent: "Link",
    });
  });

  it("throws 500 when brevo provider is missing API key or sender", async () => {
    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        { provider: "brevo", from: "", brevo: { apiKey: "" } },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(500);
    expect(caught?.message).toMatch(/BREVO_API_KEY/);
  });

  it("throws 502 when brevo returns a non-OK response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => "Unauthorized",
    });

    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        {
          provider: "brevo",
          from: "noreply@svit.edu.in",
          brevo: brevoConfig,
          fetchImpl,
        },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(502);
  });

  it("sends SigV4-signed email via AWS SES v2 API when provider is ses", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ MessageId: "ses-msg-1" }),
    });

    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Verify", html: "<p>Code</p>", text: "Code" },
      {
        provider: "ses",
        from: "SVIT Gate Pass <noreply@svit.edu.in>",
        ses: sesConfig,
        fetchImpl,
        now: new Date("2026-12-30T04:00:00.000Z"),
      },
    );

    expect(result).toEqual({ provider: "ses", id: "ses-msg-1" });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://email.ap-south-1.amazonaws.com/v2/email/outbound-emails",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "X-Amz-Date": "20261230T040000Z",
          Authorization: expect.stringMatching(
            /^AWS4-HMAC-SHA256 Credential=AKIATESTPLACEHOLDER\/20261230\/ap-south-1\/ses\/aws4_request/,
          ),
        }),
      }),
    );

    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.FromEmailAddress).toBe("SVIT Gate Pass <noreply@svit.edu.in>");
    expect(body.Destination.ToAddresses).toEqual(["student@svit.edu.in"]);
    expect(body.Content.Simple.Subject.Data).toBe("Verify");
  });

  it("throws 500 when ses provider is missing credentials", async () => {
    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        {
          provider: "ses",
          from: "noreply@svit.edu.in",
          ses: { region: "ap-south-1", accessKeyId: "", secretAccessKey: "" },
        },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(500);
    expect(caught?.message).toMatch(/AWS_SES_ACCESS_KEY_ID/);
  });

  it("throws 502 when ses returns a non-OK response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => "MessageRejected",
    });

    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        {
          provider: "ses",
          from: "noreply@svit.edu.in",
          ses: sesConfig,
          fetchImpl,
        },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(502);
  });

  it("sendPasswordResetEmail includes resetUrl in both text and html bodies", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messageId: "brevo-reset-1" }),
    });

    await sendPasswordResetEmail(
      {
        to: "student@svit.edu.in",
        name: "Asha",
        resetUrl: "http://localhost:5173/reset-password?token=abc123",
      },
      {
        provider: "brevo",
        from: "noreply@svit.edu.in",
        brevo: brevoConfig,
        fetchImpl,
      },
    );

    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.subject).toMatch(/reset/i);
    expect(body.textContent).toContain("http://localhost:5173/reset-password?token=abc123");
    expect(body.htmlContent).toContain("http://localhost:5173/reset-password?token=abc123");
  });

  it("sendPasswordResetEmail escapes HTML characters in user name", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messageId: "brevo-reset-2" }),
    });

    await sendPasswordResetEmail(
      {
        to: "student@svit.edu.in",
        name: '<script>alert("xss")</script>',
        resetUrl: "http://localhost:5173/reset-password?token=abc123",
      },
      {
        provider: "brevo",
        from: "noreply@svit.edu.in",
        brevo: brevoConfig,
        fetchImpl,
      },
    );

    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.htmlContent).not.toContain("<script>");
    expect(body.htmlContent).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });
});

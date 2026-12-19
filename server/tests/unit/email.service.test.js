import { describe, expect, it, vi } from "vitest";
import { sendEmail, sendPasswordResetEmail } from "../../src/services/email.service.js";

describe("email.service", () => {
  it("dispatches via console provider without making network calls", async () => {
    const fetchImpl = vi.fn();
    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Test", html: "<p>Hi</p>", text: "Hi" },
      { provider: "console", from: "noreply@svit.edu.in", fetchImpl },
    );

    expect(result).toEqual({ provider: "console", id: "console-mock" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("dispatches via resend provider with Bearer auth and JSON payload", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "re_123" }),
    });

    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
      {
        provider: "resend",
        apiKey: "re_test_key_placeholder",
        from: "SVIT Gate Pass <noreply@svit.edu.in>",
        fetchImpl,
      },
    );

    expect(result).toEqual({ provider: "resend", id: "re_123" });
    expect(fetchImpl).toHaveBeenCalledWith("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer re_test_key_placeholder",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "SVIT Gate Pass <noreply@svit.edu.in>",
        to: ["student@svit.edu.in"],
        subject: "Reset",
        html: "<p>Link</p>",
        text: "Link",
      }),
    });
  });

  it("throws 500 when resend provider is selected without an API key", async () => {
    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        { provider: "resend", apiKey: "", from: "noreply@svit.edu.in" },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(500);
    expect(caught?.message).toBe("Email provider is not configured");
  });

  it("throws 502 when resend API returns a non-OK response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      text: async () => "Invalid domain",
    });

    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        {
          provider: "resend",
          apiKey: "re_test_key_placeholder",
          from: "noreply@svit.edu.in",
          fetchImpl,
        },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(502);
    expect(caught?.message).toBe("Failed to send email");
  });

  it("sendPasswordResetEmail includes resetUrl in both text and html bodies", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "re_reset_1" }),
    });

    await sendPasswordResetEmail(
      {
        to: "student@svit.edu.in",
        name: "Aarav",
        resetUrl: "http://localhost:5173/reset-password?token=abc123",
      },
      {
        provider: "resend",
        apiKey: "re_test_key_placeholder",
        from: "noreply@svit.edu.in",
        fetchImpl,
      },
    );

    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.subject).toMatch(/reset/i);
    expect(body.text).toContain("http://localhost:5173/reset-password?token=abc123");
    expect(body.html).toContain("http://localhost:5173/reset-password?token=abc123");
  });

  it("sendPasswordResetEmail escapes HTML characters in user name", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "re_reset_2" }),
    });

    await sendPasswordResetEmail(
      {
        to: "student@svit.edu.in",
        name: '<script>alert("xss")</script>',
        resetUrl: "http://localhost:5173/reset-password?token=abc123",
      },
      {
        provider: "resend",
        apiKey: "re_test_key_placeholder",
        from: "noreply@svit.edu.in",
        fetchImpl,
      },
    );

    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.html).not.toContain("<script>");
    expect(body.html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });
});

import { describe, expect, it, vi } from "vitest";
import { sendEmail, sendPasswordResetEmail } from "../../src/services/email.service.js";

const smtpConfig = {
  host: "smtp.gmail.com",
  port: 465,
  user: "sender@gmail.com",
  pass: "abcdefghijklmnop",
  from: "sender@gmail.com",
};

describe("email.service", () => {
  it("dispatches via console provider without creating an SMTP transport", async () => {
    const createTransport = vi.fn();
    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Test", html: "<p>Hi</p>", text: "Hi" },
      { provider: "console", from: "noreply@svit.edu.in", createTransport },
    );

    expect(result).toEqual({ provider: "console", id: "console-mock" });
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("dispatches via smtp provider using Nodemailer", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "smtp_123" });
    const createTransport = vi.fn().mockReturnValue({ sendMail });

    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
      {
        provider: "smtp",
        from: "SVIT Gate Pass <sender@gmail.com>",
        smtp: smtpConfig,
        createTransport,
      },
    );

    expect(result).toEqual({ provider: "smtp", id: "smtp_123" });
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: "sender@gmail.com",
        pass: "abcdefghijklmnop",
      },
    });
    expect(sendMail).toHaveBeenCalledWith({
      from: "SVIT Gate Pass <sender@gmail.com>",
      to: "student@svit.edu.in",
      subject: "Reset",
      html: "<p>Link</p>",
      text: "Link",
    });
  });

  it("throws 500 when smtp provider is selected without credentials", async () => {
    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        { provider: "smtp", smtp: { host: "smtp.gmail.com", port: 465, user: "", pass: "" } },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(500);
    expect(caught?.message).toMatch(/OTP_SMTP_USER/);
  });

  it("throws 502 when SMTP delivery fails", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("Auth failed"));
    const createTransport = vi.fn().mockReturnValue({ sendMail });

    let caught;
    try {
      await sendEmail(
        { to: "student@svit.edu.in", subject: "Reset", html: "<p>Link</p>", text: "Link" },
        {
          provider: "smtp",
          smtp: smtpConfig,
          createTransport,
        },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(502);
    expect(caught?.message).toBe("Failed to send email");
  });

  it("sendPasswordResetEmail includes resetUrl in both text and html bodies", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "smtp_reset_1" });
    const createTransport = vi.fn().mockReturnValue({ sendMail });

    await sendPasswordResetEmail(
      {
        to: "student@svit.edu.in",
        name: "Aarav",
        resetUrl: "http://localhost:5173/reset-password?token=abc123",
      },
      {
        provider: "smtp",
        smtp: smtpConfig,
        createTransport,
      },
    );

    const mail = sendMail.mock.calls[0][0];
    expect(mail.subject).toMatch(/reset/i);
    expect(mail.text).toContain("http://localhost:5173/reset-password?token=abc123");
    expect(mail.html).toContain("http://localhost:5173/reset-password?token=abc123");
  });

  it("sendPasswordResetEmail escapes HTML characters in user name", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "smtp_reset_2" });
    const createTransport = vi.fn().mockReturnValue({ sendMail });

    await sendPasswordResetEmail(
      {
        to: "student@svit.edu.in",
        name: '<script>alert("xss")</script>',
        resetUrl: "http://localhost:5173/reset-password?token=abc123",
      },
      {
        provider: "smtp",
        smtp: smtpConfig,
        createTransport,
      },
    );

    const mail = sendMail.mock.calls[0][0];
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });
});

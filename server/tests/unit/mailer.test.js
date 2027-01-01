import { afterEach, describe, expect, it, vi } from "vitest";
import { resetMailerTransport, sendMail } from "../../src/utils/mailer.js";

describe("utils/mailer", () => {
  const originalEnv = {
    MAIL_HOST: process.env.MAIL_HOST,
    MAIL_PORT: process.env.MAIL_PORT,
    MAIL_USER: process.env.MAIL_USER,
    MAIL_PASS: process.env.MAIL_PASS,
    MAIL_FROM: process.env.MAIL_FROM,
  };

  afterEach(() => {
    resetMailerTransport();
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it("throws 500 when MAIL_HOST, MAIL_USER, or MAIL_PASS is missing", async () => {
    delete process.env.MAIL_HOST;
    delete process.env.MAIL_USER;
    delete process.env.MAIL_PASS;

    await expect(
      sendMail({ to: "student@svit.edu.in", subject: "Hi", text: "Hi", html: "<p>Hi</p>" }),
    ).rejects.toMatchObject({ status: 500 });
  });

  it("creates a pooled transport for Brevo on port 587 (secure: false)", async () => {
    process.env.MAIL_HOST = "smtp-relay.brevo.com";
    process.env.MAIL_PORT = "587";
    process.env.MAIL_USER = "brevo-user";
    process.env.MAIL_PASS = "brevo-pass";
    process.env.MAIL_FROM = "SVIT Gate Pass <no-reply@svit-gate.vercel.app>";

    const sendMailMock = vi.fn().mockResolvedValue({ messageId: "brevo-msg-1" });
    const createTransport = vi.fn().mockReturnValue({ sendMail: sendMailMock });

    const result = await sendMail(
      { to: "student@svit.edu.in", subject: "OTP", text: "Code: 123456", html: "<p>123456</p>" },
      { createTransport },
    );

    expect(result).toEqual({ messageId: "brevo-msg-1" });
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp-relay.brevo.com",
      port: 587,
      secure: false,
      pool: true,
      maxConnections: 5,
      auth: { user: "brevo-user", pass: "brevo-pass" },
    });
    expect(sendMailMock).toHaveBeenCalledWith({
      from: "SVIT Gate Pass <no-reply@svit-gate.vercel.app>",
      to: "student@svit.edu.in",
      subject: "OTP",
      text: "Code: 123456",
      html: "<p>123456</p>",
    });
  });

  it("uses secure: true on port 465 (Gmail / SSL SMTP)", async () => {
    process.env.MAIL_HOST = "smtp.gmail.com";
    process.env.MAIL_PORT = "465";
    process.env.MAIL_USER = "sender@gmail.com";
    process.env.MAIL_PASS = "app-pass";
    process.env.MAIL_FROM = "sender@gmail.com";

    const sendMailMock = vi.fn().mockResolvedValue({ messageId: "ssl-msg-1" });
    const createTransport = vi.fn().mockReturnValue({ sendMail: sendMailMock });

    const result = await sendMail(
      { to: "student@svit.edu.in", subject: "Reset", text: "Link", html: "<p>Link</p>" },
      { createTransport },
    );

    expect(result).toEqual({ messageId: "ssl-msg-1" });
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      pool: true,
      maxConnections: 5,
      auth: { user: "sender@gmail.com", pass: "app-pass" },
    });
  });

  it("throws 502 when SMTP sendMail rejects", async () => {
    const sendMailMock = vi.fn().mockRejectedValue(new Error("SMTP error"));
    const createTransport = vi.fn().mockReturnValue({ sendMail: sendMailMock });

    await expect(
      sendMail(
        { to: "student@svit.edu.in", subject: "Hi", text: "Hi", html: "<p>Hi</p>" },
        {
          host: "smtp-relay.brevo.com",
          port: 587,
          user: "u",
          pass: "p",
          from: "noreply@svit-gate.vercel.app",
          createTransport,
        },
      ),
    ).rejects.toMatchObject({ status: 502, message: "Failed to send email" });
  });
});

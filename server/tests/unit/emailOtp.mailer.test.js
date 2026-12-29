import { describe, expect, it, vi } from "vitest";
import { sendOtpEmail } from "../../src/modules/email-otp/emailOtp.mailer.js";

describe("emailOtp.mailer", () => {
  it("throws 500 when OTP_SMTP_USER or OTP_SMTP_PASS is missing", async () => {
    let caught;
    try {
      await sendOtpEmail("student@svit.edu.in", "123456", {
        user: "",
        pass: "",
      });
    } catch (error) {
      caught = error;
    }

    expect(caught?.status).toBe(500);
    expect(caught?.message).toMatch(/OTP_SMTP_USER/);
  });

  it("creates an SSL transport for port 465 and sends OTP email with expiry", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "msg-465" });
    const createTransport = vi.fn().mockReturnValue({ sendMail });

    const result = await sendOtpEmail("student@svit.edu.in", "482910", {
      host: "smtp.gmail.com",
      port: 465,
      user: "sender@gmail.com",
      pass: "abcdefghijklmnop",
      from: "sender@gmail.com",
      expiryMinutes: 5,
      createTransport,
    });

    expect(result).toEqual({ messageId: "msg-465" });
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: "sender@gmail.com",
        pass: "abcdefghijklmnop",
      },
    });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "sender@gmail.com",
        to: "student@svit.edu.in",
        subject: "Verify your SVIT Gate Pass email",
        text: expect.stringContaining("482910"),
        html: expect.stringContaining("482910"),
      }),
    );
    expect(sendMail.mock.calls[0][0].text).toContain("5 minutes");
  });

  it("uses secure: false when port is 587", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "msg-587" });
    const createTransport = vi.fn().mockReturnValue({ sendMail });

    await sendOtpEmail("student@svit.edu.in", "112233", {
      host: "smtp.gmail.com",
      port: 587,
      user: "sender@gmail.com",
      pass: "abcdefghijklmnop",
      from: "sender@gmail.com",
      expiryMinutes: 10,
      createTransport,
    });

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        port: 587,
        secure: false,
      }),
    );
  });
});

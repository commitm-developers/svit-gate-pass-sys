import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMailMock = vi.hoisted(() => vi.fn().mockResolvedValue({ messageId: "msg_123" }));

vi.mock("../../src/utils/mailer.js", () => ({
  sendMail: sendMailMock,
}));

import { sendEmail, sendPasswordResetEmail } from "../../src/services/email.service.js";

describe("email.service", () => {
  beforeEach(() => {
    sendMailMock.mockClear();
  });

  it("delegates sendEmail directly to utils/mailer sendMail", async () => {
    const result = await sendEmail(
      { to: "student@svit.edu.in", subject: "Test", html: "<p>Hi</p>", text: "Hi" },
      { from: "noreply@svit.edu.in" },
    );

    expect(result).toEqual({ messageId: "msg_123" });
    expect(sendMailMock).toHaveBeenCalledWith(
      { to: "student@svit.edu.in", subject: "Test", html: "<p>Hi</p>", text: "Hi" },
      { from: "noreply@svit.edu.in" },
    );
  });

  it("sendPasswordResetEmail includes resetUrl in both text and html bodies", async () => {
    await sendPasswordResetEmail({
      to: "student@svit.edu.in",
      name: "Aarav",
      resetUrl: "http://localhost:5173/reset-password?token=abc123",
    });

    const [payload] = sendMailMock.mock.calls[0];
    expect(payload.subject).toMatch(/reset/i);
    expect(payload.text).toContain("http://localhost:5173/reset-password?token=abc123");
    expect(payload.html).toContain("http://localhost:5173/reset-password?token=abc123");
  });

  it("sendPasswordResetEmail escapes HTML characters in user name", async () => {
    await sendPasswordResetEmail({
      to: "student@svit.edu.in",
      name: '<script>alert("xss")</script>',
      resetUrl: "http://localhost:5173/reset-password?token=abc123",
    });

    const [payload] = sendMailMock.mock.calls[0];
    expect(payload.html).not.toContain("<script>");
    expect(payload.html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });
});

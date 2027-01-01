import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMailMock = vi.hoisted(() => vi.fn().mockResolvedValue({ messageId: "otp_msg_1" }));

vi.mock("../../src/utils/mailer.js", () => ({
  sendMail: sendMailMock,
}));

import { sendOtpEmail } from "../../src/modules/email-otp/emailOtp.mailer.js";

describe("emailOtp.mailer", () => {
  beforeEach(() => {
    sendMailMock.mockClear();
  });

  it("sends OTP email via pooled SMTP mailer with expiry minutes", async () => {
    const result = await sendOtpEmail("student@svit.edu.in", "123456", {
      from: "noreply@svit.edu.in",
      expiryMinutes: 5,
    });

    expect(result).toEqual({ messageId: "otp_msg_1" });
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "student@svit.edu.in",
        subject: "Verify your SVIT Gate Pass email",
        text: expect.stringContaining("123456"),
        html: expect.stringContaining("123456"),
      }),
      expect.objectContaining({ from: "noreply@svit.edu.in" }),
    );
    expect(sendMailMock.mock.calls[0][0].text).toContain("5 minutes");
  });
});

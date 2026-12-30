import { describe, expect, it, vi } from "vitest";
import { sendOtpEmail } from "../../src/modules/email-otp/emailOtp.mailer.js";

describe("emailOtp.mailer", () => {
  it("throws 500 when Brevo credentials are missing", async () => {
    let caught;
    try {
      await sendOtpEmail("student@svit.edu.in", "123456", {
        provider: "brevo",
        from: "",
        brevo: { apiKey: "" },
      });
    } catch (err) {
      caught = err;
    }

    expect(caught?.status).toBe(500);
    expect(caught?.message).toMatch(/BREVO_API_KEY/);
  });

  it("sends OTP email via Brevo HTTP API", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messageId: "brevo-otp-1" }),
    });

    const result = await sendOtpEmail("student@svit.edu.in", "123456", {
      provider: "brevo",
      from: "noreply@svit.edu.in",
      brevo: { apiKey: "xkeysib-test-placeholder" },
      expiryMinutes: 5,
      fetchImpl,
    });

    expect(result).toEqual({ provider: "brevo", id: "brevo-otp-1" });
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.to).toEqual([{ email: "student@svit.edu.in" }]);
    expect(body.subject).toMatch(/verify/i);
    expect(body.textContent).toContain("123456");
    expect(body.textContent).toContain("5 minutes");
    expect(body.htmlContent).toContain("123456");
  });

  it("sends OTP email via AWS SES v2 API", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ MessageId: "ses-otp-1" }),
    });

    const result = await sendOtpEmail("student@svit.edu.in", "654321", {
      provider: "ses",
      from: "noreply@svit.edu.in",
      ses: {
        region: "ap-south-1",
        accessKeyId: "AKIATESTPLACEHOLDER",
        secretAccessKey: "secret-test-placeholder",
      },
      expiryMinutes: 10,
      fetchImpl,
    });

    expect(result).toEqual({ provider: "ses", id: "ses-otp-1" });
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.Destination.ToAddresses).toEqual(["student@svit.edu.in"]);
    expect(body.Content.Simple.Body.Text.Data).toContain("654321");
    expect(body.Content.Simple.Body.Text.Data).toContain("10 minutes");
  });
});

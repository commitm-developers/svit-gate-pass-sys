import crypto from "node:crypto";
import { env } from "../config/env.js";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function hmac(key, value) {
  return crypto.createHmac("sha256", key).update(value, "utf8").digest();
}

function formatAmzDate(date) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

/**
 * Parses `"Display Name <email@domain>"` or `"email@domain"` into `{ email, name }`.
 */
export function parseSender(from, defaultName = env.email.fromName) {
  const raw = String(from || "").trim();
  const match = raw.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim() || defaultName,
      email: match[2].trim(),
    };
  }
  return {
    name: defaultName,
    email: raw,
  };
}

/**
 * Signs an AWS SES v2 HTTP POST request using Signature Version 4 (zero dependencies).
 */
function signAwsSesRequest({ region, accessKeyId, secretAccessKey, sessionToken, body, now }) {
  const service = "ses";
  const host = `email.${region}.amazonaws.com`;
  const canonicalUri = "/v2/email/outbound-emails";
  const { amzDate, dateStamp } = formatAmzDate(now);
  const payloadHash = sha256Hex(body);

  const headers = {
    "content-type": "application/json",
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (sessionToken) {
    headers["x-amz-security-token"] = sessionToken;
  }

  const sortedHeaderKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headers[k]}\n`).join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    "POST",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      "Content-Type": "application/json",
      "X-Amz-Content-Sha256": payloadHash,
      "X-Amz-Date": amzDate,
      ...(sessionToken ? { "X-Amz-Security-Token": sessionToken } : {}),
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

async function sendViaBrevo({ to, subject, html, text, from, fromName, brevo, fetchImpl }) {
  if (!brevo?.apiKey || !from) {
    throw new AppError(
      500,
      ERROR_CODES.INTERNAL_ERROR,
      "Brevo email provider is not configured. Please set BREVO_API_KEY and EMAIL_FROM.",
    );
  }

  const sender = parseSender(from, fromName);
  const payload = {
    sender: sender.name ? { name: sender.name, email: sender.email } : { email: sender.email },
    to: [{ email: to }],
    subject,
    htmlContent: html,
    textContent: text,
  };

  let response;
  try {
    response = await fetchImpl(brevo.apiUrl || "https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevo.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    logger.error({ err: error?.message, to, subject }, "Brevo email request failed");
    throw new AppError(502, ERROR_CODES.INTERNAL_ERROR, "Failed to send email");
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    logger.error({ status: response.status, errorText, to, subject }, "Brevo delivery failed");
    throw new AppError(502, ERROR_CODES.INTERNAL_ERROR, "Failed to send email");
  }

  const data = await response.json().catch(() => ({}));
  logger.info({ provider: "brevo", id: data?.messageId || null, to, subject }, "Email dispatched");
  return { provider: "brevo", id: data?.messageId || null };
}

async function sendViaSes({ to, subject, html, text, from, ses, fetchImpl, now }) {
  if (!ses?.region || !ses?.accessKeyId || !ses?.secretAccessKey || !from) {
    throw new AppError(
      500,
      ERROR_CODES.INTERNAL_ERROR,
      "AWS SES email provider is not configured. Please set AWS_SES_REGION, AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY, and EMAIL_FROM.",
    );
  }

  const body = JSON.stringify({
    FromEmailAddress: from,
    Destination: {
      ToAddresses: [to],
    },
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: {
          Text: { Data: text, Charset: "UTF-8" },
          Html: { Data: html, Charset: "UTF-8" },
        },
      },
    },
  });

  const signed = signAwsSesRequest({
    region: ses.region,
    accessKeyId: ses.accessKeyId,
    secretAccessKey: ses.secretAccessKey,
    sessionToken: ses.sessionToken,
    body,
    now,
  });

  let response;
  try {
    response = await fetchImpl(signed.url, {
      method: "POST",
      headers: signed.headers,
      body,
    });
  } catch (error) {
    logger.error({ err: error?.message, to, subject }, "AWS SES email request failed");
    throw new AppError(502, ERROR_CODES.INTERNAL_ERROR, "Failed to send email");
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    logger.error({ status: response.status, errorText, to, subject }, "AWS SES delivery failed");
    throw new AppError(502, ERROR_CODES.INTERNAL_ERROR, "Failed to send email");
  }

  const data = await response.json().catch(() => ({}));
  logger.info({ provider: "ses", id: data?.MessageId || null, to, subject }, "Email dispatched");
  return { provider: "ses", id: data?.MessageId || null };
}

/**
 * Sends an email through the configured provider ("console", "brevo", or "ses").
 * Uses Node's built-in fetch and crypto (no nodemailer dependency).
 * Supports dependency injection of provider options and fetchImpl for testing.
 */
export async function sendEmail(
  { to, subject, html, text },
  {
    provider = env.email.provider,
    from = env.email.from,
    fromName = env.email.fromName,
    brevo = env.email.brevo,
    ses = env.email.ses,
    fetchImpl = globalThis.fetch,
    now = new Date(),
  } = {},
) {
  if (provider === "console") {
    logger.info({ to, from, subject }, "Email dispatched via console provider");
    return { provider: "console", id: "console-mock" };
  }

  if (provider === "brevo") {
    return sendViaBrevo({ to, subject, html, text, from, fromName, brevo, fetchImpl });
  }

  if (provider === "ses") {
    return sendViaSes({ to, subject, html, text, from, ses, fetchImpl, now });
  }

  throw new AppError(500, ERROR_CODES.INTERNAL_ERROR, `Unsupported email provider: ${provider}`);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends a password reset email containing the single-use reset link.
 */
export async function sendPasswordResetEmail({ to, name, resetUrl }, options) {
  const greeting = name ? `Hi ${name},` : "Hi,";
  const escapedGreeting = escapeHtml(greeting);
  const escapedResetUrl = escapeHtml(resetUrl);
  const subject = "Reset your SVIT Gate Pass password";
  const text = [
    greeting,
    "",
    "We received a request to reset your SVIT Gate Pass password.",
    `Reset your password using this link: ${resetUrl}`,
    "",
    "This link expires shortly and can only be used once. If you did not request a reset, you can ignore this email.",
  ].join("\n");
  const html = [
    `<p>${escapedGreeting}</p>`,
    "<p>We received a request to reset your SVIT Gate Pass password.</p>",
    `<p><a href="${escapedResetUrl}">Reset your password</a></p>`,
    "<p>This link expires shortly and can only be used once. If you did not request a reset, you can ignore this email.</p>",
  ].join("");

  return sendEmail({ to, subject, html, text }, options);
}

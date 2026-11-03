import { config } from "../config.js";
import { HttpError } from "../errors.js";

export async function sendEmail({ to, subject, htmlContent, textContent }) {
  if (!config.BREVO_API_KEY || !config.BREVO_SENDER_EMAIL) {
    throw new HttpError(503, "Email delivery is not configured.", "EMAIL_NOT_CONFIGURED");
  }
  let response;
  try {
    response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": config.BREVO_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { email: config.BREVO_SENDER_EMAIL, name: config.BREVO_SENDER_NAME },
        to: [{ email: to }],
        subject,
        htmlContent,
        textContent,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("Brevo email request could not be completed", {
      error: error instanceof Error ? error.message : "Unknown transport error",
    });
    throw new HttpError(502, "Could not deliver email right now.", "EMAIL_DELIVERY_FAILED");
  }
  if (!response.ok) {
    const detail = await response.text();
    console.error("Brevo email request failed", { status: response.status, detail });
    throw new HttpError(502, "Could not deliver email right now.", "EMAIL_DELIVERY_FAILED");
  }
}

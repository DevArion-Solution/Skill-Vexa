import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

dotenv.config({
  path: [
    fileURLToPath(new URL("../.env", import.meta.url)),
    fileURLToPath(new URL("../../.env", import.meta.url)),
  ],
});

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url().refine((value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol), "DATABASE_URL must be a PostgreSQL connection URL"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().regex(/^[1-9]\d*[smhd]$/).default("1h"),
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: z.string().min(12).max(72),
  ADMIN_NAME: z.string().min(1).default("SkillVexa Admin"),
  BREVO_API_KEY: z.string().optional().default(""),
  BREVO_SENDER_EMAIL: z.string().email().optional().or(z.literal("")).default(""),
  BREVO_SENDER_NAME: z.string().optional().default("SkillVexa"),
  BREVO_CONTACT_EMAIL: z.string().email().optional().or(z.literal("")).default(""),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),
  FORMSPREE_ENDPOINT: z.string().url().refine((value) => {
    const endpoint = new URL(value);
    return endpoint.protocol === "https:" &&
      endpoint.hostname === "formspree.io" &&
      /^\/f\/[A-Za-z0-9-]+$/.test(endpoint.pathname);
  }, "FORMSPREE_ENDPOINT must be an HTTPS Formspree form endpoint").optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_REDIRECT_URI: z.string().url().optional().or(z.literal("")).default(""),
  STRIPE_SECRET_KEY: z.string().optional().default(""),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),
  STRIPE_PRICE_MONTHLY: z.string().optional().default(""),
  STRIPE_PRICE_QUARTERLY: z.string().optional().default(""),
  STRIPE_PRICE_ANNUAL: z.string().optional().default(""),
  STRIPE_PRICE_LIFETIME: z.string().optional().default(""),
  CONTACT_FORM_RECIPIENT: z.string().email().optional().or(z.literal("")).default(""),
});

const result = configSchema.superRefine((value, context) => {
  const cloudinaryValues = [
    value.CLOUDINARY_CLOUD_NAME,
    value.CLOUDINARY_API_KEY,
    value.CLOUDINARY_API_SECRET,
  ];
  if (cloudinaryValues.some(Boolean) && cloudinaryValues.some((entry) => !entry)) {
    context.addIssue({
      code: "custom",
      path: ["CLOUDINARY_CLOUD_NAME"],
      message: "Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET together.",
    });
  }
}).safeParse(process.env);
if (!result.success) {
  const formatted = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid backend environment:\n${formatted}`);
}

export const config = {
  ...result.data,
  cloudinaryConfigured: Boolean(result.data.CLOUDINARY_CLOUD_NAME && result.data.CLOUDINARY_API_KEY && result.data.CLOUDINARY_API_SECRET),
  GOOGLE_REDIRECT_URI: result.data.GOOGLE_REDIRECT_URI || `${result.data.FRONTEND_URL.replace(/\/$/, "")}/api/auth/google/callback`,
  isProduction: result.data.NODE_ENV === "production",
};

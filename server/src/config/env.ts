
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ override: true });

const optionalTrimmedString = z.preprocess(
  value => typeof value === "string" ? value.trim() : value,
  z.string().optional()
);

const schema = z.object({
  PORT: z.coerce.number().default(5000),

  CLIENT_ORIGIN: z.preprocess(
    value => typeof value === "string" ? value.trim() : value,
    z.string().default("http://localhost:5173")
  ),

  SUPABASE_URL: z.preprocess(
    value => typeof value === "string" ? value.trim() : value,
    z.string().url().optional().or(z.literal(""))
  ),

  SUPABASE_ANON_KEY: optionalTrimmedString,
  SUPABASE_SERVICE_ROLE_KEY: optionalTrimmedString,

  GEMINI_API_KEY: optionalTrimmedString,

  GEMINI_MODEL: z.preprocess(
    value => typeof value === "string" ? value.trim() : value,
    z.string().min(1).default("gemini-3.8-flash")
  ),

  KEENABLE_API_KEY: optionalTrimmedString,

  CROSSREF_MAILTO: optionalTrimmedString,
  OPENALEX_API_KEY: optionalTrimmedString,
  CRON_SECRET: optionalTrimmedString
});

export const env = schema.parse(process.env);

export function requireEnv(name: keyof typeof env): string {
  const value = env[name];

  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value.trim();
}

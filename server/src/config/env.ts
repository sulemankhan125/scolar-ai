import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ override: true });

const schema = z.object({
  PORT: z.coerce.number().default(5000),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
  SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
  KEENABLE_API_KEY: z.string().optional(),
  CROSSREF_MAILTO: z.string().optional(),
  OPENALEX_API_KEY: z.string().optional(),
  CRON_SECRET: z.string().optional()
});

export const env = schema.parse(process.env);

export function requireEnv(name: keyof typeof env): string {
  const value = env[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}


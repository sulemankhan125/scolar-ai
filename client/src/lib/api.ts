
import { supabase } from "./supabase";

const API_URL = (
  import.meta.env.VITE_API_URL?.trim() ||
  (import.meta.env.PROD
    ? "https://scolar-ai-api.vercel.app/api/v1"
    : "http://localhost:5000/api/v1")
).replace(/\/+$/, "");

export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (!supabase) {
    throw new Error("Supabase is not configured yet.");
  }

  const {
    data: { session }
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Please sign in to continue.");
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  const response = await fetch(`${API_URL}${normalizedPath}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      ...options.headers
    }
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || `Request failed (${response.status})`);
  }

  return result as T;
}

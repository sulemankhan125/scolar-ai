import type { Request, Response, NextFunction } from "express";
import { getSupabaseAdmin } from "../lib/supabase.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Authentication required",
      message: "Provide a valid Supabase access token."
    });
    return;
  }

  const token = header.slice(7).trim();

  if (!token) {
    res.status(401).json({ error: "Missing access token" });
    return;
  }

  try {
    const { data, error } = await getSupabaseAdmin().auth.getUser(token);

    if (error || !data.user) {
      res.status(401).json({ error: "Invalid or expired access token" });
      return;
    }

    req.userId = data.user.id;
    req.userEmail = data.user.email;
    next();
  } catch (error) {
    next(error);
  }
}

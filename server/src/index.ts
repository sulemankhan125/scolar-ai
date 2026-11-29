import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { isSupabaseConfigured } from "./lib/supabase.js";
import researchRoutes from "./routes/research.js";
import workspaceRoutes from "./routes/workspace.js";
import briefsRoutes from "./routes/briefs.js";
import cronRoutes from "./routes/cron.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin: env.CLIENT_ORIGIN,
  credentials: true
}));
app.use(express.json({ limit: "1mb" }));

app.use("/api", rateLimit({
  windowMs: 60_000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false
}));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "operational",
    service: "SCOLAR AI API",
    version: "1.0.0",
    integrations: {
      supabase: isSupabaseConfigured(),
      gemini: Boolean(env.GEMINI_API_KEY),
      keenable: Boolean(env.KEENABLE_API_KEY)
    },
    timestamp: new Date().toISOString()
  });
});

app.use("/api/v1/research-runs", researchRoutes);
app.use("/api/v1/weekly-briefs", briefsRoutes);
app.use("/api/v1/cron", cronRoutes);
app.use("/api/v1", workspaceRoutes);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "API route not found" });
});

app.use((
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  console.error("[SCOLAR AI API]", error.message);
  res.status(500).json({
    error: "Internal server error",
    message: "The request could not be completed."
  });
});

app.listen(env.PORT, () => {
  console.log(`SCOLAR AI API running at http://localhost:${env.PORT}`);
});




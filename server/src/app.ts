
import express from "express";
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
app.set('trust proxy', 1);

app.disable("x-powered-by");
app.use(helmet());

const allowedOrigins = new Set([
  env.CLIENT_ORIGIN,
  "https://scolar-ai-web.vercel.app",
  "http://localhost:5173"
]);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked origin: ${origin}`));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "apikey",
      "x-client-info"
    ]
  })
);

app.use(express.json({ limit: "1mb" }));

app.use(
  "/api",
  rateLimit({
    windowMs: 60000,
    limit: 100,
    standardHeaders: "draft-8",
    legacyHeaders: false
  })
);

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "scolar-ai-api",
    supabaseConfigured: isSupabaseConfigured()
  });
});

app.use("/api/v1/research-runs", researchRoutes);
app.use("/api/v1/weekly-briefs", briefsRoutes);
app.use("/api/v1/cron", cronRoutes);
app.use("/api/v1", workspaceRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("API error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
);

export default app;


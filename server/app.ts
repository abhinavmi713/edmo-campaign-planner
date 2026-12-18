import { existsSync } from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import { canUsePlanner, requirePlanner, requireSession, signIn, signOut } from "./auth";
import { listAudit } from "./audit";
import { confirmAction, sendMessage } from "./chat/service";
import { config } from "./config";
import { AppError } from "./errors";
import {
  approveAsset,
  approvePlan,
  createPlan,
  editAsset,
  getPlanDetail,
  launchPlan,
  listPlans,
  regenerateAsset,
  reopenPlan,
  updateBrief,
  updateOption,
} from "./planner";
import { listUsers } from "./repository";
import { chatActionSchema, chatMessageSchema, loginSchema, parse } from "./validation";

type Params = Record<string, string>;

function plannerRoutes() {
  const router = express.Router();
  router.use(requirePlanner);

  router.get("/plans", async (_req, res) => {
    res.json({ plans: await listPlans() });
  });
  router.post("/plans", async (req, res) => {
    res.status(201).json(await createPlan(req.user!, req.body));
  });
  router.get("/plans/:id", async (req: Request<Params>, res) => {
    res.json(await getPlanDetail(req.params.id));
  });
  router.patch("/plans/:id", async (req: Request<Params>, res) => {
    res.json(await updateBrief(req.user!, req.params.id, req.body));
  });
  router.patch("/plans/:id/options/:optionId", async (req: Request<Params>, res) => {
    res.json(await updateOption(req.user!, req.params.id, req.params.optionId, req.body));
  });
  router.post("/plans/:id/approve", async (req: Request<Params>, res) => {
    res.json(await approvePlan(req.user!, req.params.id));
  });
  router.post("/plans/:id/reopen", async (req: Request<Params>, res) => {
    res.json(await reopenPlan(req.user!, req.params.id));
  });
  router.post("/plans/:id/launch", async (req: Request<Params>, res) => {
    res.json(await launchPlan(req.user!, req.params.id, req.body?.confirm === true));
  });
  router.patch("/plans/:id/assets/:assetId", async (req: Request<Params>, res) => {
    res.json(await editAsset(req.user!, req.params.id, req.params.assetId, req.body?.content));
  });
  router.post("/plans/:id/assets/:assetId/approve", async (req: Request<Params>, res) => {
    res.json(await approveAsset(req.user!, req.params.id, req.params.assetId));
  });
  router.post("/plans/:id/assets/:assetId/regenerate", async (req: Request<Params>, res) => {
    res.json(await regenerateAsset(req.user!, req.params.id, req.params.assetId));
  });

  router.get("/audit", async (req, res) => {
    const planId = typeof req.query.planId === "string" ? req.query.planId : undefined;
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 1000);
    const entries = await listAudit(planId, limit + 1);
    res.json({ entries: entries.slice(0, limit), hasMore: entries.length > limit });
  });

  router.post("/chat", async (req, res) => {
    const { text, planId } = parse(chatMessageSchema, req.body);
    res.json({ reply: await sendMessage(req.user!, text, planId ?? null) });
  });
  router.post("/chat/confirm", async (req, res) => {
    res.json({ reply: await confirmAction(req.user!, parse(chatActionSchema, req.body?.action)) });
  });

  return router;
}

function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: error.message, issues: error.issues });
    return;
  }
  const type = (error as { type?: string }).type;
  if (type === "entity.parse.failed") {
    res.status(400).json({ error: "Request body must be valid JSON." });
    return;
  }
  if (type === "entity.too.large") {
    res.status(413).json({ error: "Request body is too large." });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "200kb" }));
  app.use(cookieParser(config().sessionSecret));

  const api = express.Router();
  api.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  api.get("/users", async (_req, res) => {
    res.json({ users: await listUsers() });
  });
  api.post("/auth/login", async (req, res) => {
    const { userId } = parse(loginSchema, req.body);
    res.json({ user: await signIn(res, userId) });
  });
  api.post("/auth/logout", (_req, res) => {
    signOut(res);
    res.json({ ok: true });
  });
  api.get("/auth/me", requireSession, (req, res) => {
    res.json({ user: req.user, canUsePlanner: canUsePlanner(req.user!) });
  });
  api.get("/auth/planner-access", requirePlanner, (_req, res) => {
    res.json({ ok: true });
  });
  api.use(plannerRoutes());
  api.use((_req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  app.use("/api", api);

  const clientDir = path.resolve("dist/client");
  if (config().production && existsSync(clientDir)) {
    app.use(express.static(clientDir, { index: false, maxAge: "1h" }));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(clientDir, "index.html"));
    });
  }

  app.use(errorHandler);
  return app;
}

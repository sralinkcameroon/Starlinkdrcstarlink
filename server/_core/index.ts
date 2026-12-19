import "dotenv/config";
import express, { type Request } from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import {
  handleTelegramWebhook,
  getTelegramApproval,
  requestTelegramApproval,
  startTelegramWebhook,
} from "../telegram";

function requestWebhookUrl(req: Request) {
  if (process.env.TELEGRAM_WEBHOOK_URL) return process.env.TELEGRAM_WEBHOOK_URL;
  const host = req.get("host");
  if (!host) return undefined;
  const forwardedProtocol = req.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProtocol || (req.secure ? "https" : "http");
  return `${protocol}://${host}/api/telegram/webhook`;
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.post("/api/telegram/webhook", async (req, res) => {
    const accepted = await handleTelegramWebhook(
      req.body as Parameters<typeof handleTelegramWebhook>[0],
      req.get("x-telegram-bot-api-secret-token"),
    ).catch(error => {
      console.error("Telegram webhook handling error:", error instanceof Error ? error.message : "unknown error");
      return false;
    });
    if (!accepted) {
      res.status(401).end();
      return;
    }
    res.status(200).end();
  });
  app.post("/api/telegram/approval", async (req, res) => {
    const { step, phone, bundleId, bundleNumber, plan } = req.body ?? {};
    const validStep = step === "phone" || step === "bundle";
    const validPlan = plan && ["name", "data", "price", "validity"].every(key => typeof plan[key] === "string");
    const validPhone = typeof phone === "string" && /^\+243[0-9]{9}$/.test(phone.trim());
    const validBundleId = step === "phone"
      ? typeof bundleId === "string" && /^\d{4}$/.test(bundleId) && bundleNumber === undefined
      : bundleId === undefined && typeof bundleNumber === "string" && /^\d{6}$/.test(bundleNumber);

    if (!validStep || !validPlan || !validPhone || !validBundleId) {
      res.status(400).json({ error: "Invalid approval request" });
      return;
    }

    try {
      const approval = await requestTelegramApproval({
        step,
        phone: phone.trim(),
        bundleId,
        bundleNumber,
        plan,
        webhookUrl: requestWebhookUrl(req),
      });
      res.status(202).json(approval);
    } catch (error) {
      console.error("Telegram approval request failed:", error instanceof Error ? error.message : "unknown error");
      res.status(503).json({ error: "Telegram approval is unavailable" });
    }
  });
  app.get("/api/telegram/approval/:id", (req, res) => {
    const approval = getTelegramApproval(req.params.id);
    if (!approval) {
      res.status(404).json({ error: "Approval request not found" });
      return;
    }
    res.set("Cache-Control", "no-store").json(approval);
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  startTelegramWebhook();

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });

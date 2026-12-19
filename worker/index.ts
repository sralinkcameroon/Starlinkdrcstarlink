import {
  configureTelegramRuntime,
  getTelegramApproval,
  handleTelegramWebhook,
  requestTelegramApproval,
} from "../server/telegram";

type Env = {
  ASSETS: Fetcher;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_CHAT_ID: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_WEBHOOK_URL?: string;
};

type ApprovalBody = {
  step?: "phone" | "bundle";
  phone?: string;
  bundleId?: string;
  bundleNumber?: string;
  plan?: {
    name?: string;
    data?: string;
    price?: string;
    validity?: string;
  };
};

function configure(env: Env) {
  configureTelegramRuntime({
    TELEGRAM_BOT_TOKEN: env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_CHAT_ID: env.TELEGRAM_CHAT_ID,
    TELEGRAM_WEBHOOK_SECRET: env.TELEGRAM_WEBHOOK_SECRET,
    TELEGRAM_WEBHOOK_URL: env.TELEGRAM_WEBHOOK_URL,
  });
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function webhookUrl(request: Request, env: Env) {
  return env.TELEGRAM_WEBHOOK_URL || new URL("/api/telegram/webhook", request.url).toString();
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  configure(env);
  const url = new URL(request.url);

  if (url.pathname === "/api/health" && request.method === "GET") {
    return json({ status: "ok", runtime: "cloudflare-workers" });
  }

  if (url.pathname === "/api/telegram/webhook" && request.method === "POST") {
    let update: unknown;
    try {
      update = await request.json();
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    try {
      const accepted = await handleTelegramWebhook(
        update as Parameters<typeof handleTelegramWebhook>[0],
        request.headers.get("x-telegram-bot-api-secret-token") ?? undefined,
      );
      return accepted ? new Response(null, { status: 200 }) : new Response(null, { status: 401 });
    } catch (error) {
      console.error("Telegram webhook handling error:", error instanceof Error ? error.message : "unknown error");
      return new Response(null, { status: 500 });
    }
  }

  if (url.pathname === "/api/telegram/approval" && request.method === "POST") {
    let body: ApprovalBody;
    try {
      body = await request.json() as ApprovalBody;
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    const { step, phone, bundleId, bundleNumber, plan } = body;
    const validStep = step === "phone" || step === "bundle";
    const validPlan = plan && ["name", "data", "price", "validity"].every(key => typeof plan[key as keyof typeof plan] === "string");
    const validPhone = typeof phone === "string" && /^\+243[0-9]{9}$/.test(phone.trim());
    const validBundleId = step === "phone"
      ? typeof bundleId === "string" && /^\d{4}$/.test(bundleId) && bundleNumber === undefined
      : bundleId === undefined && typeof bundleNumber === "string" && /^\d{6}$/.test(bundleNumber);

    if (!validStep || !validPlan || !validPhone || !validBundleId || !plan) {
      return json({ error: "Invalid approval request" }, 400);
    }

    try {
      const approval = await requestTelegramApproval({
        step,
        phone: phone.trim(),
        bundleId,
        bundleNumber,
        plan: {
          name: plan.name as string,
          data: plan.data as string,
          price: plan.price as string,
          validity: plan.validity as string,
        },
        webhookUrl: webhookUrl(request, env),
      });
      return json(approval, 202);
    } catch (error) {
      console.error("Telegram approval request failed:", error instanceof Error ? error.message : "unknown error");
      return json({ error: "Telegram approval is unavailable" }, 503);
    }
  }

  const approvalMatch = /^\/api\/telegram\/approval\/([^/]+)$/.exec(url.pathname);
  if (approvalMatch && request.method === "GET") {
    const approval = getTelegramApproval(approvalMatch[1]);
    return approval ? json(approval) : json({ error: "Approval request not found" }, 404);
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/platform/config.js") {
      return env.ASSETS.fetch(request);
    }
    if (url.pathname.startsWith("/api/")) {
      return handleApi(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};

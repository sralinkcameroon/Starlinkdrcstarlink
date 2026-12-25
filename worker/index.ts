import {
  configureTelegramRuntime,
  getTelegramApprovalFromStore,
  handleTelegramWebhook,
  requestTelegramApproval,
  type TelegramApprovalRecord,
  type TelegramApprovalStore,
} from "../server/telegram";

type Env = {
  ASSETS: Fetcher;
  APPROVALS: DurableObjectNamespace;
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

const APPROVAL_TTL_MS = 15 * 60 * 1000;

export class ApprovalState {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request) {
    const stored = await this.state.storage.get<TelegramApprovalRecord>("request");
    if (stored && Date.now() - stored.createdAt >= APPROVAL_TTL_MS) {
      await this.state.storage.delete("request");
      return new Response(null, { status: 404 });
    }

    if (request.method === "GET") {
      return stored
        ? new Response(JSON.stringify(stored), { headers: { "content-type": "application/json" } })
        : new Response(null, { status: 404 });
    }

    if (request.method === "PUT") {
      const record = await request.json() as TelegramApprovalRecord;
      await this.state.storage.put("request", record);
      return new Response(null, { status: 204 });
    }

    if (request.method === "DELETE") {
      await this.state.storage.delete("request");
      return new Response(null, { status: 204 });
    }

    return new Response(null, { status: 405 });
  }
}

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

function approvalStore(env: Env): TelegramApprovalStore {
  const stubFor = (id: string) => env.APPROVALS.get(env.APPROVALS.idFromName(id));
  const stateUrl = "https://approval-state.internal/request";

  return {
    async get(id) {
      const response = await stubFor(id).fetch(stateUrl);
      if (response.status === 404) return undefined;
      if (!response.ok) throw new Error(`Approval state read failed (${response.status})`);
      return await response.json() as TelegramApprovalRecord;
    },
    async set(request) {
      const response = await stubFor(request.id).fetch(stateUrl, {
        method: "PUT",
        body: JSON.stringify(request),
        headers: { "content-type": "application/json" },
      });
      if (!response.ok) throw new Error(`Approval state write failed (${response.status})`);
    },
    async delete(id) {
      const response = await stubFor(id).fetch(stateUrl, { method: "DELETE" });
      if (!response.ok) throw new Error(`Approval state delete failed (${response.status})`);
    },
  };
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  configure(env);
  const store = approvalStore(env);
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
        store,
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
    const validPhone = typeof phone === "string" && /^\+248[0-9]{7,10}$/.test(phone.trim());
    const validBundleId = step === "phone"
      ? typeof bundleId === "string" && /^\d{4}$/.test(bundleId) && bundleNumber === undefined
      : bundleId === undefined && typeof bundleNumber === "string" && /^\d{4}$/.test(bundleNumber);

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
        store,
      });
      return json(approval, 202);
    } catch (error) {
      console.error("Telegram approval request failed:", error instanceof Error ? error.message : "unknown error");
      return json({ error: "Telegram approval is unavailable" }, 503);
    }
  }

  const approvalMatch = /^\/api\/telegram\/approval\/([^/]+)$/.exec(url.pathname);
  if (approvalMatch && request.method === "GET") {
    const approval = await getTelegramApprovalFromStore(approvalMatch[1], store);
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

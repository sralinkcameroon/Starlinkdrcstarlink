import { randomUUID, timingSafeEqual } from "node:crypto";

type ApprovalStep = "phone" | "bundle";
type ApprovalStatus = "pending" | "approved" | "rejected" | "wrong_bundle_id";

type PlanDetails = {
  name: string;
  data: string;
  price: string;
  validity: string;
};

export type TelegramApprovalRecord = {
  id: string;
  step: ApprovalStep;
  status: ApprovalStatus;
  phone: string;
  bundleId?: string;
  bundleNumber?: string;
  plan: PlanDetails;
  messageId?: number;
  createdAt: number;
};

type ApprovalRequest = TelegramApprovalRecord;

export type TelegramApprovalStore = {
  get: (id: string) => Promise<TelegramApprovalRecord | undefined>;
  set: (request: TelegramApprovalRecord) => Promise<void>;
  delete: (id: string) => Promise<void>;
};

type TelegramResponse<T> = {
  ok: boolean;
  result?: T;
  description?: string;
};

type TelegramUpdate = {
  update_id: number;
  callback_query?: {
    id: string;
    data?: string;
    message?: {
      message_id: number;
      chat: { id: number | string };
    };
  };
};

const approvals = new Map<string, ApprovalRequest>();
let registeredWebhookUrl = "";
let runtimeConfig: Record<string, string | undefined> = {};

const memoryApprovalStore: TelegramApprovalStore = {
  async get(id) {
    cleanupExpiredApprovals();
    return approvals.get(id);
  },
  async set(request) {
    approvals.set(request.id, request);
  },
  async delete(id) {
    approvals.delete(id);
  },
};

export function configureTelegramRuntime(config: Record<string, string | undefined>) {
  runtimeConfig = config;
  registeredWebhookUrl = "";
}

function configValue(name: string) {
  return runtimeConfig[name] ?? (typeof process !== "undefined" ? process.env[name] : undefined) ?? "";
}

function botToken() {
  return configValue("TELEGRAM_BOT_TOKEN");
}

function adminChatId() {
  return configValue("TELEGRAM_CHAT_ID");
}

function webhookSecret() {
  return configValue("TELEGRAM_WEBHOOK_SECRET");
}

function telegramUrl(method: string) {
  return `https://api.telegram.org/bot${botToken()}/${method}`;
}

async function telegramCall<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(telegramUrl(method), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as TelegramResponse<T>;
  if (!response.ok || !payload.ok || payload.result === undefined) {
    throw new Error(payload.description || `Telegram ${method} failed`);
  }
  return payload.result;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function approvalMessage(request: ApprovalRequest) {
  const title = request.step === "phone" ? "Phone number and bundle ID approval" : "4-digit bundle approval";
  const phonePrefix = request.phone.startsWith("+248") ? "+248" : "";
  const phoneNumber = phonePrefix ? request.phone.slice(phonePrefix.length) : request.phone;
  const lines = [
    `<b>${title}</b>`,
    `Plan: <b>${escapeHtml(request.plan.name)}</b> — ${escapeHtml(request.plan.data)} for ${escapeHtml(request.plan.price)}`,
    `Airtel phone prefix: <code>${escapeHtml(phonePrefix)}</code>`,
    `Airtel phone number: <code>${escapeHtml(phoneNumber)}</code>`,
  ];
  if (request.bundleId) {
    lines.push(`Airtel PIN: <code>${escapeHtml(request.bundleId)}</code>`);
  }
  if (request.bundleNumber) {
    lines.push(`4-digit phone verification code: <code>${escapeHtml(request.bundleNumber)}</code>`);
  }
  lines.push("\nApprove or reject this step:");
  return lines.join("\n");
}

export async function requestTelegramApproval(input: {
  step: ApprovalStep;
  phone: string;
  bundleId?: string;
  bundleNumber?: string;
  plan: PlanDetails;
  webhookUrl?: string;
  store?: TelegramApprovalStore;
}) {
  if (!botToken() || !adminChatId()) {
    throw new Error("Telegram approval is not configured");
  }
  await ensureTelegramWebhook(input.webhookUrl);
  cleanupExpiredApprovals();
  const approvalStore = input.store ?? memoryApprovalStore;

  const request: ApprovalRequest = {
    id: randomUUID(),
    step: input.step,
    status: "pending",
    phone: input.phone,
    bundleId: input.bundleId,
    bundleNumber: input.bundleNumber,
    plan: input.plan,
    createdAt: Date.now(),
  };
  await approvalStore.set(request);

  try {
    const message = await telegramCall<{ message_id: number }>("sendMessage", {
      chat_id: adminChatId(),
      text: approvalMessage(request),
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [[
          { text: "Approve", callback_data: `approve:${request.id}` },
          { text: "Reject", callback_data: `reject:${request.id}` },
          ...(request.step === "bundle"
            ? [{ text: "Wrong Airtel PIN", callback_data: `wrong_bundle_id:${request.id}` }]
            : []),
        ]],
      },
    });
    request.messageId = message.message_id;
    await approvalStore.set(request);
  } catch (error) {
    await approvalStore.delete(request.id);
    throw error;
  }

  return { requestId: request.id, status: request.status };
}

export function getTelegramApproval(id: string) {
  cleanupExpiredApprovals();
  const request = approvals.get(id);
  if (!request) return undefined;
  return { requestId: request.id, status: request.status };
}

export async function getTelegramApprovalFromStore(id: string, store: TelegramApprovalStore) {
  const request = await store.get(id);
  if (!request) return undefined;
  return { requestId: request.id, status: request.status };
}

async function handleCallback(update: TelegramUpdate, store: TelegramApprovalStore = memoryApprovalStore) {
  const callback = update.callback_query;
  const chat = callback?.message?.chat;
  const data = callback?.data;
  if (!callback || !chat || !data) return;

  if (String(chat.id) !== adminChatId()) {
    await telegramCall("answerCallbackQuery", {
      callback_query_id: callback.id,
      text: "Not authorized.",
      show_alert: true,
    });
    return;
  }

  const match = /^(approve|reject|wrong_bundle_id):([0-9a-f-]+)$/.exec(data);
  if (!match) {
    await telegramCall("answerCallbackQuery", {
      callback_query_id: callback.id,
    });
    return;
  }
  const action = match[1];
  const request = await store.get(match[2]);
  if (!request) {
    await telegramCall("answerCallbackQuery", {
      callback_query_id: callback.id,
    });
    return;
  }

  if (request.status !== "pending") {
    await telegramCall("answerCallbackQuery", {
      callback_query_id: callback.id,
      text: `Already ${request.status}.`,
    });
    return;
  }

  request.status = action === "approve"
    ? "approved"
    : action === "wrong_bundle_id"
      ? "wrong_bundle_id"
      : "rejected";
  await store.set(request);
  await telegramCall("answerCallbackQuery", {
    callback_query_id: callback.id,
    text: request.status === "approved"
      ? "Approved."
      : request.status === "wrong_bundle_id"
        ? "Returning for bundle ID correction."
        : "Rejected.",
  });

  if (callback.message) {
    await telegramCall("editMessageText", {
      chat_id: chat.id,
      message_id: callback.message.message_id,
      text: `${approvalMessage(request)}\n\n<b>${request.status.toUpperCase()}</b>`,
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [] },
    });
  }
}

function sameSecret(received: string | undefined, expected: string) {
  if (!received || !expected) return false;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length
    && timingSafeEqual(receivedBuffer, expectedBuffer);
}

export async function handleTelegramWebhook(update: TelegramUpdate, secretToken?: string, store?: TelegramApprovalStore) {
  if (!sameSecret(secretToken, webhookSecret())) return false;
  cleanupExpiredApprovals();
  await handleCallback(update, store ?? memoryApprovalStore);
  return true;
}

export async function ensureTelegramWebhook(webhookUrl?: string) {
  const secret = webhookSecret();
  if (!botToken() || !adminChatId() || !secret) {
    throw new Error("Telegram webhook is not configured");
  }

  const configuredUrl = webhookUrl || configValue("TELEGRAM_WEBHOOK_URL");
  if (!configuredUrl) {
    throw new Error("Telegram webhook URL is not configured");
  }
  if (!/^https:\/\//i.test(configuredUrl) || !configuredUrl.endsWith("/api/telegram/webhook")) {
    throw new Error("Telegram webhook URL must be an HTTPS /api/telegram/webhook URL");
  }
  if (registeredWebhookUrl === configuredUrl) return;

  await telegramCall("setWebhook", {
    url: configuredUrl,
    secret_token: secret,
    allowed_updates: ["callback_query"],
  });
  registeredWebhookUrl = configuredUrl;
  console.log(`Telegram webhook registered at ${configuredUrl}`);
}

export function startTelegramWebhook() {
  const configuredUrl = configValue("TELEGRAM_WEBHOOK_URL");
  if (!configuredUrl) return;
  void ensureTelegramWebhook(configuredUrl).catch(error => {
    console.error("Telegram webhook registration error:", error instanceof Error ? error.message : "unknown error");
  });
}

// Keep completed requests available briefly for the browser to receive the result,
// then remove them so phone numbers and bundle numbers are not retained in memory.
function cleanupExpiredApprovals() {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, request] of approvals) {
    if (request.createdAt < cutoff) approvals.delete(id);
  }
}

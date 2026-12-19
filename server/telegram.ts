import { randomUUID } from "node:crypto";

type ApprovalStep = "phone" | "bundle";
type ApprovalStatus = "pending" | "approved" | "rejected" | "wrong_bundle_id";

type PlanDetails = {
  name: string;
  data: string;
  price: string;
  validity: string;
};

type ApprovalRequest = {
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
let updateOffset = 0;
let pollingStarted = false;

function botToken() {
  return process.env.TELEGRAM_BOT_TOKEN ?? "";
}

function adminChatId() {
  return process.env.TELEGRAM_CHAT_ID ?? "";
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
  const title = request.step === "phone" ? "Phone number and bundle ID approval" : "6-digit bundle approval";
  const phonePrefix = request.phone.startsWith("+243") ? "+243" : "";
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
    lines.push(`6-digit phone verification code: <code>${escapeHtml(request.bundleNumber)}</code>`);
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
}) {
  if (!botToken() || !adminChatId()) {
    throw new Error("Telegram approval is not configured");
  }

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
  approvals.set(request.id, request);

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
  } catch (error) {
    approvals.delete(request.id);
    throw error;
  }

  return { requestId: request.id, status: request.status };
}

export function getTelegramApproval(id: string) {
  const request = approvals.get(id);
  if (!request) return undefined;
  return { requestId: request.id, status: request.status };
}

async function handleCallback(update: TelegramUpdate) {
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
      text: "This request has expired.",
      show_alert: true,
    });
    return;
  }
  const action = match[1];
  const request = approvals.get(match[2]);
  if (!request) {
    await telegramCall("answerCallbackQuery", {
      callback_query_id: callback.id,
      text: "This request has expired.",
      show_alert: true,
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

async function pollTelegram() {
  while (pollingStarted) {
    try {
      const updates = await telegramCall<TelegramUpdate[]>("getUpdates", {
        offset: updateOffset,
        timeout: 20,
        allowed_updates: ["callback_query"],
      });
      for (const update of updates) {
        updateOffset = update.update_id + 1;
        await handleCallback(update);
      }
    } catch (error) {
      console.error("Telegram polling error:", error instanceof Error ? error.message : "unknown error");
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}

export function startTelegramPolling() {
  if (pollingStarted || !botToken() || !adminChatId()) return;
  pollingStarted = true;
  void pollTelegram();
}

// Keep completed requests available briefly for the browser to receive the result,
// then remove them so phone numbers and bundle numbers are not retained in memory.
setInterval(() => {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, request] of approvals) {
    if (request.createdAt < cutoff) approvals.delete(id);
  }
}, 60 * 1000).unref();

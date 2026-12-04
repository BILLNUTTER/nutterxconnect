import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  GetSupportConfigResponse,
  InitiateSupportPaymentBody,
  InitiateSupportPaymentResponse,
  ReceivePaylorSupportWebhookBody,
  ReceivePaylorSupportWebhookHeader,
  ReceivePaylorSupportWebhookResponse,
} from "@workspace/api-zod";
import type { ApiError as ApiErrorBody } from "@workspace/api-zod";

const router: IRouter = Router();
const supportPromptCooldownMs = 60_000;
const recentSupportPrompts = new Map<string, number>();

type PaylorConfig = {
  apiKey: string;
  webhookSecret: string;
  maxAmountKes: number;
  callbackUrl: string;
  channelId?: string;
};

type ConfigResult =
  | { config: PaylorConfig; missing: [] }
  | { config: null; missing: string[] };

type RequestWithRawBody = Request & { rawBody?: Buffer };

function sendApiError(res: Response, status: number, error: string): void {
  const body: ApiErrorBody = { error };
  res.status(status).json(body);
}

function loadPaylorConfig(): ConfigResult {
  const missing: string[] = [];
  const apiKey = process.env.PAYLOR_API_KEY?.trim();
  const webhookSecret = process.env.PAYLOR_WEBHOOK_SECRET?.trim();
  const rawMaxAmount = process.env.PAYLOR_MAX_SUPPORT_KES?.trim();
  const configuredCallbackUrl = process.env.PAYLOR_CALLBACK_URL?.trim();
  const replitDomain = process.env.REPLIT_DOMAINS?.split(",")[0]?.trim();
  const callbackUrl =
    configuredCallbackUrl ||
    (replitDomain ? `https://${replitDomain}/api/support/paylor/webhook` : "");
  const parsedMaxAmount = Number(rawMaxAmount);

  if (!apiKey) missing.push("PAYLOR_API_KEY");
  if (!webhookSecret) missing.push("PAYLOR_WEBHOOK_SECRET");
  if (!rawMaxAmount || !Number.isSafeInteger(parsedMaxAmount) || parsedMaxAmount < 1) {
    missing.push("PAYLOR_MAX_SUPPORT_KES");
  }

  try {
    if (!callbackUrl || new URL(callbackUrl).protocol !== "https:") {
      missing.push("PAYLOR_CALLBACK_URL");
    }
  } catch {
    missing.push("PAYLOR_CALLBACK_URL");
  }

  if (missing.length > 0 || !apiKey || !webhookSecret) {
    return { config: null, missing: [...new Set(missing)] };
  }

  return {
    config: {
      apiKey,
      webhookSecret,
      maxAmountKes: parsedMaxAmount,
      callbackUrl,
      channelId: process.env.PAYLOR_CHANNEL_ID?.trim() || undefined,
    },
    missing: [],
  };
}

function normalizeKenyanPhone(value: string): string | null {
  let phone = value.trim().replace(/[\s()-]/g, "");
  if (phone.startsWith("+")) phone = phone.slice(1);

  if (/^0[17]\d{8}$/.test(phone)) {
    phone = `254${phone.slice(1)}`;
  }

  return /^254(?:1\d{8}|7\d{8})$/.test(phone) ? phone : null;
}

function isAllowedOrigin(req: Request): boolean {
  const origin = req.get("origin");
  if (!origin) return true;

  try {
    if (new URL(origin).host === req.get("host")) return true;
  } catch {
    return false;
  }

  const allowedOrigins = new Set(
    (process.env.NUTTERX_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  return allowedOrigins.has(origin);
}

function getPhoneCooldownKey(phone: string): string {
  return createHash("sha256").update(phone).digest("hex");
}

function reservePhonePrompt(phone: string): { allowed: boolean; key: string; createdAt: number } {
  const key = getPhoneCooldownKey(phone);
  const now = Date.now();

  for (const [savedKey, savedAt] of recentSupportPrompts) {
    if (now - savedAt >= supportPromptCooldownMs) recentSupportPrompts.delete(savedKey);
  }

  const lastPromptAt = recentSupportPrompts.get(key);
  if (lastPromptAt && now - lastPromptAt < supportPromptCooldownMs) {
    return { allowed: false, key, createdAt: lastPromptAt };
  }

  recentSupportPrompts.set(key, now);
  return { allowed: true, key, createdAt: now };
}

router.get("/support/config", (req, res): void => {
  const { config, missing } = loadPaylorConfig();
  if (!config) {
    req.log.warn({ missing }, "Paylor support payments are not configured");
    sendApiError(res, 503, "Support checkout is not available right now.");
    return;
  }

  res.json(GetSupportConfigResponse.parse({ maxAmountKes: config.maxAmountKes }));
});

router.post("/support/paylor/stk-push", async (req, res): Promise<void> => {
  if (!isAllowedOrigin(req)) {
    sendApiError(res, 403, "This request is not allowed.");
    return;
  }

  const parsed = InitiateSupportPaymentBody.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(res, 400, "Enter a valid phone number and whole amount in KSh.");
    return;
  }

  const { config, missing } = loadPaylorConfig();
  if (!config) {
    req.log.warn({ missing }, "Paylor support payments are not configured");
    sendApiError(res, 503, "Support checkout is not available right now.");
    return;
  }

  const phone = normalizeKenyanPhone(parsed.data.phone);
  if (!phone) {
    sendApiError(res, 400, "Enter a valid Kenyan M-Pesa number.");
    return;
  }

  if (
    !Number.isSafeInteger(parsed.data.amount) ||
    parsed.data.amount < 1 ||
    parsed.data.amount > config.maxAmountKes
  ) {
    sendApiError(
      res,
      400,
      `Enter an amount between KSh 1 and KSh ${config.maxAmountKes.toLocaleString()}.`,
    );
    return;
  }

  const reservation = reservePhonePrompt(phone);
  if (!reservation.allowed) {
    sendApiError(res, 429, "Please wait a minute before requesting another prompt for this number.");
    return;
  }

  const reference = `NX-SUPPORT-${randomUUID()}`;
  const body = {
    phone,
    amount: parsed.data.amount,
    reference,
    description: "NutterX support",
    callbackUrl: config.callbackUrl,
    ...(config.channelId ? { channelId: config.channelId } : {}),
  };

  try {
    const paylorResponse = await fetch(
      "https://api.paylorke.com/api/v1/merchants/payments/stk-push",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": reference,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      },
    );

    const responseBody: unknown = await paylorResponse.json().catch(() => null);
    if (!paylorResponse.ok) {
      const providerError =
        responseBody && typeof responseBody === "object"
          ? (responseBody as { error?: { code?: unknown } }).error?.code
          : undefined;
      req.log.warn(
        {
          paylorStatus: paylorResponse.status,
          paylorCode: typeof providerError === "string" ? providerError : undefined,
        },
        "Paylor did not accept the support payment request",
      );
      sendApiError(
        res,
        502,
        "We could not send the M-Pesa prompt. Please check the number and try again later.",
      );
      return;
    }

    if (
      !responseBody ||
      typeof responseBody !== "object" ||
      typeof (responseBody as { transactionId?: unknown }).transactionId !== "string"
    ) {
      req.log.warn({ paylorStatus: paylorResponse.status }, "Paylor returned an unexpected payment response");
      sendApiError(
        res,
        502,
        "We could not confirm that the M-Pesa prompt was sent. Please try again later.",
      );
      return;
    }

    res.json(
      InitiateSupportPaymentResponse.parse({
        status:
          typeof (responseBody as { status?: unknown }).status === "string"
            ? (responseBody as { status: string }).status
            : "SENT",
        message: "Prompt sent. Complete the payment using the M-Pesa prompt on your phone.",
      }),
    );
  } catch (error) {
    req.log.warn(
      { err: error instanceof Error ? error.name : "unknown" },
      "Paylor support payment request failed",
    );
    sendApiError(res, 502, "We could not send the M-Pesa prompt. Please try again later.");
  }
});

router.post("/support/paylor/webhook", (req, res): void => {
  const { config, missing } = loadPaylorConfig();
  if (!config) {
    req.log.warn({ missing }, "Paylor webhook received before support payments were configured");
    sendApiError(res, 503, "Webhook verification is not configured.");
    return;
  }

  const signature = req.get("x-webhook-signature");
  const header = ReceivePaylorSupportWebhookHeader.safeParse({
    "X-Webhook-Signature": signature,
  });
  const rawBody = (req as RequestWithRawBody).rawBody;
  if (!header.success || !rawBody || !/^[a-f\d]{64}$/i.test(signature ?? "")) {
    sendApiError(res, 401, "Invalid webhook signature.");
    return;
  }

  const expected = createHmac("sha256", config.webhookSecret).update(rawBody).digest();
  const supplied = Buffer.from(signature!, "hex");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    sendApiError(res, 401, "Invalid webhook signature.");
    return;
  }

  const payload = ReceivePaylorSupportWebhookBody.safeParse(req.body);
  if (!payload.success) {
    sendApiError(res, 400, "Invalid webhook payload.");
    return;
  }

  req.log.info(
    {
      event: payload.data.event,
      reference: payload.data.transaction.reference,
      amount: payload.data.transaction.amount,
      status: payload.data.transaction.status,
      receiptPresent: Boolean(payload.data.transaction.mpesaReceipt),
    },
    "Verified Paylor support payment event",
  );
  res.json(ReceivePaylorSupportWebhookResponse.parse({ received: true }));
});

export default router;

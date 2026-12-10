import fs from "node:fs";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging, type Messaging } from "firebase-admin/messaging";
import { env } from "../config/env.js";

export interface PushPayload {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushDeliveryResult {
  sent: number;
  invalidTokens: string[];
}

const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

let cachedMessaging: Messaging | null | undefined;

function getFirebaseServiceAccountJson(): string {
  const rawJson = env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
    || (env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim()
      ? fs.readFileSync(env.FIREBASE_SERVICE_ACCOUNT_PATH.trim(), "utf8")
      : "");

  if (rawJson) return rawJson;

  const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_PRIVATE_KEY: privateKey } = env;
  if (!projectId || !clientEmail || !privateKey) return "";

  return JSON.stringify({
    project_id: projectId,
    client_email: clientEmail,
    private_key: privateKey.replace(/\\n/g, "\n"),
  });
}

function getFirebaseMessaging(): Messaging | null {
  if (cachedMessaging !== undefined) return cachedMessaging;

  const rawJson = getFirebaseServiceAccountJson();

  if (!rawJson) {
    cachedMessaging = null;
    return null;
  }

  try {
    const serviceAccount = JSON.parse(rawJson);
    const app = getApps()[0] ?? initializeApp({ credential: cert(serviceAccount) });
    cachedMessaging = getMessaging(app);
  } catch (error) {
    console.error("[push] failed to initialize Firebase Admin", error instanceof Error ? error.message : "unknown error");
    cachedMessaging = null;
  }

  return cachedMessaging;
}

/** Sends an FCM multicast notification and returns any dead/unregistered tokens to prune. */
export async function sendPushNotification(payload: PushPayload): Promise<PushDeliveryResult> {
  const uniqueTokens = [...new Set(payload.tokens.map((token) => token.trim()).filter(Boolean))];
  if (uniqueTokens.length === 0) return { sent: 0, invalidTokens: [] };

  const messaging = getFirebaseMessaging();
  if (!messaging) return { sent: 0, invalidTokens: [] };

  const response = await messaging.sendEachForMulticast({
    tokens: uniqueTokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: payload.data,
    android: {
      priority: "high",
      notification: {
        channelId: "bob_default",
      },
    },
  });

  const invalidTokens: string[] = [];
  response.responses.forEach((item, index) => {
    const code = item.error?.code;
    if (!item.success && code && INVALID_TOKEN_CODES.has(code)) {
      const token = uniqueTokens[index];
      if (token) invalidTokens.push(token);
    }
  });

  return { sent: response.successCount, invalidTokens };
}

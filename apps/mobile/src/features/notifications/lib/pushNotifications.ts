import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { authApi } from "@/features/auth/api/auth.api";
import {
  getNotificationDestination,
  NOTIFICATION_TYPES,
  type AppNotification,
  type NotificationDestination,
  type NotificationType,
} from "../types/notification.types";

const PUSH_TOKEN_STORAGE_KEY = "bob.fcmPushToken";
export const ANDROID_NOTIFICATION_CHANNEL_ID = "bob_default";

let handlerConfigured = false;

export function configureForegroundPushHandler() {
  if (handlerConfigured) return;
  handlerConfigured = true;
  // Socket.IO already updates active screens live; avoid noisy banners while the user is in the app.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export function isExpoGoClient(): boolean {
  return (
    Constants.executionEnvironment === "storeClient" ||
    Constants.appOwnership === "expo"
  );
}

export async function ensureAndroidNotificationChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(ANDROID_NOTIFICATION_CHANNEL_ID, {
    name: "BOB Notifications",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#4F8266",
  });
}

/** Requests OS notification permission and returns the native FCM device token (or null if unavailable). */
export async function registerForFcmPushToken(): Promise<string | null> {
  if (Platform.OS === "web" || isExpoGoClient()) return null;

  await ensureAndroidNotificationChannel();

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== "granted") return null;

  try {
    const tokenResult = await Notifications.getDevicePushTokenAsync();
    const token = typeof tokenResult.data === "string" ? tokenResult.data.trim() : "";
    if (!token) return null;

    await SecureStore.setItemAsync(PUSH_TOKEN_STORAGE_KEY, token);
    await authApi.registerPushToken(token);
    return token;
  } catch {
    return null;
  }
}

export async function syncUpdatedPushToken(token: string) {
  const trimmed = token.trim();
  if (!trimmed) return;
  await SecureStore.setItemAsync(PUSH_TOKEN_STORAGE_KEY, trimmed);
  await authApi.registerPushToken(trimmed);
}

export async function unregisterStoredPushToken() {
  try {
    const token = await SecureStore.getItemAsync(PUSH_TOKEN_STORAGE_KEY);
    if (!token) return;
    await SecureStore.deleteItemAsync(PUSH_TOKEN_STORAGE_KEY);
    await authApi.unregisterPushToken(token);
  } catch {
    // Logout and account deletion must continue even if network push cleanup fails.
  }
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

export function parseNotificationDestination(
  rawData: Record<string, unknown> | undefined
): NotificationDestination | null {
  if (!rawData) return null;
  const rawType = rawData.type;
  if (
    typeof rawType !== "string" ||
    !(NOTIFICATION_TYPES as readonly string[]).includes(rawType)
  ) {
    return null;
  }

  const fakeNotification = {
    _id: asOptionalString(rawData.notificationId) ?? "",
    recipientId: "",
    type: rawType as NotificationType,
    data: {
      jobId: asOptionalString(rawData.jobId),
      originalJobId: asOptionalString(rawData.originalJobId),
      applicationId: asOptionalString(rawData.applicationId),
      workerId: asOptionalString(rawData.workerId),
      messageId: asOptionalString(rawData.messageId),
    },
    createdAt: "",
    updatedAt: "",
  } satisfies AppNotification;

  return getNotificationDestination(fakeNotification);
}

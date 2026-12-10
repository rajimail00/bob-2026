import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { authApi } from "@/features/auth/api/auth.api";
import {
  parseNotificationDestination,
  registerForFcmPushToken,
  unregisterStoredPushToken,
} from "../lib/pushNotifications";

jest.mock("react-native", () => ({ Platform: { OS: "android" } }));
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { executionEnvironment: "bare", appOwnership: "standalone" },
}));
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ status: "granted" })),
  requestPermissionsAsync: jest.fn(async () => ({ status: "granted" })),
  getDevicePushTokenAsync: jest.fn(async () => ({ type: "fcm", data: "fcm_token_test_12345" })),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("@/features/auth/api/auth.api", () => ({
  authApi: {
    registerPushToken: jest.fn(async () => undefined),
    unregisterPushToken: jest.fn(async () => undefined),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  Constants.executionEnvironment = "bare";
  Constants.appOwnership = "standalone";
});

test("skips remote push token registration when running inside Expo Go", async () => {
  Constants.executionEnvironment = "storeClient";
  Constants.appOwnership = "expo";

  const token = await registerForFcmPushToken();

  expect(token).toBeNull();
  expect(Notifications.getDevicePushTokenAsync).not.toHaveBeenCalled();
  expect(authApi.registerPushToken).not.toHaveBeenCalled();
});

test("registers FCM token and notification channel on standalone Android builds", async () => {
  const token = await registerForFcmPushToken();

  expect(token).toBe("fcm_token_test_12345");
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
    "bob_default",
    expect.objectContaining({ importance: 4 })
  );
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("bob.fcmPushToken", "fcm_token_test_12345");
  expect(authApi.registerPushToken).toHaveBeenCalledWith("fcm_token_test_12345");
});

test("unregisters stored push token cleanly on logout", async () => {
  SecureStore.getItemAsync.mockResolvedValueOnce("fcm_token_test_12345");

  await unregisterStoredPushToken();

  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("bob.fcmPushToken");
  expect(authApi.unregisterPushToken).toHaveBeenCalledWith("fcm_token_test_12345");
});

test("parses FCM notification data payloads into app destinations", () => {
  expect(
    parseNotificationDestination({
      type: "new_application",
      jobId: "job-1",
      applicationId: "app-2",
    })
  ).toEqual({
    screen: "ApplicantProfile",
    params: { jobId: "job-1", applicationId: "app-2" },
  });

  expect(
    parseNotificationDestination({
      type: "new_message",
      jobId: "job-1",
      workerId: "worker-9",
    })
  ).toEqual({
    screen: "Chat",
    params: { jobId: "job-1", workerId: "worker-9" },
  });

  expect(
    parseNotificationDestination({
      type: "offer_received",
      jobId: "job-1",
    })
  ).toEqual({
    screen: "JobDetail",
    params: { jobId: "job-1" },
  });

  expect(parseNotificationDestination({ type: "unknown_type" })).toBeNull();
});

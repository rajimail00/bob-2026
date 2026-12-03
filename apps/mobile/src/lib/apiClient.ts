import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import Constants from "expo-constants";
import i18n from "@/lib/i18n";
import { useAuthStore } from "@/features/auth/store/authStore";

// EXPO_PUBLIC_API_URL lets Expo Go target a local/staging backend without editing
// committed app configuration. The configured hosted API remains the default.
const apiUrl = process.env.EXPO_PUBLIC_API_URL
  ?? (Constants.expoConfig?.extra?.apiUrl as string | undefined)
  ?? "http://localhost:4000/api/v1";

export const apiClient = axios.create({ baseURL: apiUrl, timeout: 15000 });

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

let refreshInFlight: Promise<string | null> | null = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const isAuthEndpoint = originalRequest?.url?.includes("/auth/login") || originalRequest?.url?.includes("/auth/refresh");

    if (error.response?.status === 401 && originalRequest && !originalRequest._retried && !isAuthEndpoint) {
      originalRequest._retried = true;

      refreshInFlight ??= refreshAccessToken();
      const newAccessToken = await refreshInFlight;
      refreshInFlight = null;

      if (newAccessToken) {
        originalRequest.headers.set("Authorization", `Bearer ${newAccessToken}`);
        return apiClient(originalRequest);
      }

      await useAuthStore.getState().signOut();
    }

    return Promise.reject(error);
  }
);

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) return null;

  try {
    const { data } = await axios.post(`${apiUrl}/auth/refresh`, { refreshToken });
    await useAuthStore.getState().setTokens(data.accessToken, data.refreshToken);
    return data.accessToken as string;
  } catch {
    return null;
  }
}

export interface ApiErrorBody {
  error: { code: string; errorId?: string; message: string; details?: unknown };
}

export function getApiErrorId(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const body = error.response?.data as ApiErrorBody | undefined;
  return body?.error?.errorId;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  const errorId = getApiErrorId(error);
  if (errorId) {
    const translationKey = `apiErrors.${errorId}`;
    if (i18n.exists(translationKey)) return i18n.t(translationKey);
  }
  return fallback;
}

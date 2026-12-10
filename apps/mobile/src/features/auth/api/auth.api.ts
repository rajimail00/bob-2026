import { apiClient } from "@/lib/apiClient";
import type { AuthUser, Locale, NotificationPreferences, SavedAddress, TokenPair } from "../types/auth.types";

export const authApi = {
  async register(input: { email: string; password: string; locale: Locale }) {
    const { data } = await apiClient.post<{ userId: string; email: string }>("/auth/register", input);
    return data;
  },

  async verifyEmail(input: { email: string; code: string }) {
    const { data } = await apiClient.post<{ user: AuthUser } & TokenPair>("/auth/verify-email", input);
    return data;
  },

  async resendCode(email: string) {
    await apiClient.post("/auth/resend-code", { email });
  },

  async login(input: { email: string; password: string }) {
    const { data } = await apiClient.post<{ user: AuthUser } & TokenPair>("/auth/login", input);
    return data;
  },

  async forgotPassword(email: string) {
    await apiClient.post("/auth/forgot-password", { email });
  },

  async resetPassword(input: { email: string; code: string; password: string }) {
    await apiClient.post("/auth/reset-password", input);
  },

  async logout() {
    await apiClient.post("/auth/logout");
  },

  async deleteAccount() {
    await apiClient.delete("/auth/account");
  },

  async completeProfile(input: { firstName: string; lastName: string; photoUrl?: string | null; phone?: string }) {
    const { data } = await apiClient.post<{ user: AuthUser }>("/auth/profile", input);
    return data.user;
  },

  async completeWorkerProfile(input: { categories: string[]; serviceHours: "standard" | "24h" }) {
    const { data } = await apiClient.post<{ user: AuthUser }>("/auth/worker-profile", input);
    return data.user;
  },

  async me() {
    const { data } = await apiClient.get<{ user: AuthUser }>("/auth/me");
    return data.user;
  },

  async updateNotificationPreferences(input: Partial<NotificationPreferences>) {
    const { data } = await apiClient.patch<{ user: AuthUser }>(
      "/auth/notification-preferences",
      input
    );
    return data.user;
  },

  async updateLocale(locale: Locale) {
    const { data } = await apiClient.patch<{ user: AuthUser }>("/auth/locale", { locale });
    return data.user;
  },

  async saveAddress(slot: string, input: Omit<SavedAddress, "slot">) {
    const { data } = await apiClient.put<{ user: AuthUser }>(`/auth/saved-addresses/${slot}`, input);
    return data.user;
  },

  async createSavedAddress(input: Omit<SavedAddress, "slot">) {
    const { data } = await apiClient.post<{ user: AuthUser }>("/auth/saved-addresses", input);
    return data.user;
  },

  async deleteSavedAddress(slot: string) {
    const { data } = await apiClient.delete<{ user: AuthUser }>(`/auth/saved-addresses/${slot}`);
    return data.user;
  },

  async registerPushToken(token: string) {
    await apiClient.post("/auth/push-token", { token });
  },

  async unregisterPushToken(token: string) {
    await apiClient.delete("/auth/push-token", { data: { token } });
  },
};

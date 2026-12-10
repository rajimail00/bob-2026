import { useMutation, useQueryClient } from "@tanstack/react-query";
import { disconnectSocket } from "@/lib/socket";
import { setAppLocale } from "@/lib/i18n";
import { unregisterStoredPushToken } from "@/features/notifications/lib/pushNotifications";
import { authApi } from "../api/auth.api";
import { useAuthStore } from "../store/authStore";
import type { AuthUser, Locale, NotificationPreferences, SavedAddress } from "../types/auth.types";

export function useRegister() {
  return useMutation({
    mutationFn: (input: { email: string; password: string; locale: Locale }) => authApi.register(input),
  });
}

export function useResendCode() {
  return useMutation({ mutationFn: (email: string) => authApi.resendCode(email) });
}

export function useVerifyEmail() {
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { email: string; code: string }) => authApi.verifyEmail(input),
    onSuccess: async (data) => {
      await setTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      await setAppLocale(data.user.locale);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
}

export function useLogin() {
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { email: string; password: string }) => authApi.login(input),
    onSuccess: async (data) => {
      await setTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      await setAppLocale(data.user.locale);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: (email: string) => authApi.forgotPassword(email) });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (input: { email: string; code: string; password: string }) =>
      authApi.resetPassword(input),
  });
}

export function useLogout() {
  const signOut = useAuthStore((s) => s.signOut);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await unregisterStoredPushToken();
      await authApi.logout();
    },
    onSettled: async () => {
      disconnectSocket();
      await signOut();
      queryClient.clear();
    },
  });
}
export function useDeleteAccount() {
  const signOut = useAuthStore((s) => s.signOut);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await unregisterStoredPushToken();
      await authApi.deleteAccount();
    },
    onSuccess: async () => {
      disconnectSocket();
      await signOut();
      queryClient.clear();
    },
  });
}

export function useCompleteProfile() {
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { firstName: string; lastName: string; photoUrl?: string | null; phone?: string }) =>
  authApi.completeProfile(input),
    onSuccess: async (user) => {
      setUser(user);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
}

export function useCompleteWorkerProfile() {
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { categories: string[]; serviceHours: "standard" | "24h" }) =>
      authApi.completeWorkerProfile(input),
    onSuccess: async (user) => {
      setUser(user);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      await queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
  });
}

export function useUpdateNotificationPreferences() {
  const setUser = useAuthStore((state) => state.setUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: Partial<NotificationPreferences>) =>
      authApi.updateNotificationPreferences(input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ["auth", "me"] });
      const previousUser = useAuthStore.getState().user;
      if (previousUser) {
        setUser({
          ...previousUser,
          notificationPrefs: { ...previousUser.notificationPrefs, ...input },
        });
      }
      return { previousUser };
    },
    onError: (_error, _input, context) => {
      if (context?.previousUser) setUser(context.previousUser as AuthUser);
    },
    onSuccess: (user) => {
      setUser(user);
      queryClient.setQueryData(["auth", "me"], user);
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
}

export function useUpdateLocale() {
  const setUser = useAuthStore((state) => state.setUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (locale: Locale) => authApi.updateLocale(locale),
    onSuccess: async (user) => {
      setUser(user);
      queryClient.setQueryData(["auth", "me"], user);
      await setAppLocale(user.locale);
    },
  });
}

function useUserUpdateMutation<TInput>(mutationFn: (input: TInput) => Promise<AuthUser>) {
  const setUser = useAuthStore((state) => state.setUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async (user) => {
      setUser(user);
      queryClient.setQueryData(["auth", "me"], user);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
}

export function useSaveAddress() {
  return useUserUpdateMutation(({ slot, address }: { slot: string; address: Omit<SavedAddress, "slot"> }) =>
    authApi.saveAddress(slot, address)
  );
}

export function useCreateSavedAddress() {
  return useUserUpdateMutation((address: Omit<SavedAddress, "slot">) => authApi.createSavedAddress(address));
}

export function useDeleteSavedAddress() {
  return useUserUpdateMutation((slot: string) => authApi.deleteSavedAddress(slot));
}

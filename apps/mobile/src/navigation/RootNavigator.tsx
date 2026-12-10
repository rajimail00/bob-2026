import { NavigationContainer, useNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useState } from "react";
import { useAuthStore } from "@/features/auth/store/authStore";
import { CreateProfileScreen } from "@/features/auth/screens/CreateProfileScreen";
import { useMe } from "@/features/auth/hooks/useMe";
import { LoadingState } from "@/components/ui/states/LoadingState";
import { Screen } from "@/components/ui/Screen";
import { usePushNotifications } from "@/features/notifications/hooks/usePushNotifications";
import { AuthNavigator } from "./AuthNavigator";
import { MainTabNavigator } from "./MainTabNavigator";
import { AdminNavigator } from "./AdminNavigator";
import type { RootStackParamList } from "./types";
import { useNotificationEvents } from "@/features/notifications/hooks/useNotificationEvents";

const Stack = createNativeStackNavigator<RootStackParamList>();

function AuthenticatedApp() {
  useNotificationEvents();
  return <MainTabNavigator />;
}

function AuthenticatedProfileSetup() {
  useNotificationEvents();
  return <CreateProfileScreen />;
}

function AuthenticatedAdmin() {
  return <AdminNavigator />;
}

/**
 * Single source of truth for which stack the app shows:
 * no session -> Auth; session but no first/last name yet -> CreateProfile; otherwise -> Main tabs.
 * This is the in-app equivalent of role/route guarding — screens never decide this themselves.
 */
export function RootNavigator() {
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const [isNavigationReady, setIsNavigationReady] = useState(false);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const { data: user, isLoading: isMeLoading } = useMe();

  const hasSession = Boolean(accessToken && user);
  const hasCompletedProfile = Boolean(user?.firstName && user?.lastName);

  usePushNotifications({
    isAuthenticated: hasSession,
    canNavigateToMain: isHydrated && !isMeLoading && hasSession && hasCompletedProfile && user?.role !== "admin",
    isNavigationReady,
    navigationRef,
  });

  if (!isHydrated || (accessToken && isMeLoading)) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} onReady={() => setIsNavigationReady(true)}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!hasSession ? (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        ) : user?.role === "admin" ? (
          <Stack.Screen name="Admin" component={AuthenticatedAdmin} />
        ) : !hasCompletedProfile ? (
          <Stack.Screen name="CreateProfile" component={AuthenticatedProfileSetup} />
        ) : (
          <Stack.Screen name="Main" component={AuthenticatedApp} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

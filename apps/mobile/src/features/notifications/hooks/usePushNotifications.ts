import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import type { NavigationContainerRefWithCurrent } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import type { RootStackParamList } from "@/navigation/types";
import type { NotificationDestination } from "../types/notification.types";
import { notificationKeys } from "./useNotifications";
import {
  configureForegroundPushHandler,
  isExpoGoClient,
  parseNotificationDestination,
  registerForFcmPushToken,
  syncUpdatedPushToken,
} from "../lib/pushNotifications";

interface UsePushNotificationsOptions {
  isAuthenticated: boolean;
  canNavigateToMain: boolean;
  isNavigationReady: boolean;
  navigationRef: NavigationContainerRefWithCurrent<RootStackParamList>;
}

export function usePushNotifications({
  isAuthenticated,
  canNavigateToMain,
  isNavigationReady,
  navigationRef,
}: UsePushNotificationsOptions) {
  const queryClient = useQueryClient();
  const pendingDestinationRef = useRef<NotificationDestination | null>(null);

  const flushPendingNavigation = () => {
    const destination = pendingDestinationRef.current;
    if (!destination || !canNavigateToMain || !isNavigationReady || !navigationRef.isReady()) {
      return;
    }

    pendingDestinationRef.current = null;
    if (destination.screen === "ApplicantProfile") {
      navigationRef.navigate("Main", {
        screen: "Home",
        params: { screen: "ApplicantProfile", params: destination.params },
      });
    } else if (destination.screen === "Chat") {
      navigationRef.navigate("Main", {
        screen: "Home",
        params: { screen: "Chat", params: destination.params },
      });
    } else {
      navigationRef.navigate("Main", {
        screen: "Home",
        params: { screen: "JobDetail", params: destination.params },
      });
    }
  };

  useEffect(() => {
    flushPendingNavigation();
  });

  useEffect(() => {
    if (!isAuthenticated || isExpoGoClient()) return;

    configureForegroundPushHandler();
    void registerForFcmPushToken();

    // Handle a notification tap that cold-started the app before navigation mounted.
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!response) return;
        const destination = parseNotificationDestination(
          response.notification.request.content.data as Record<string, unknown> | undefined
        );
        if (destination) {
          pendingDestinationRef.current = destination;
          flushPendingNavigation();
        }
      })
      .catch(() => undefined);

    const tokenSub = Notifications.addPushTokenListener((event) => {
      if (typeof event.data === "string") {
        void syncUpdatedPushToken(event.data).catch(() => undefined);
      }
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      const destination = parseNotificationDestination(
        response.notification.request.content.data as Record<string, unknown> | undefined
      );
      if (destination) {
        pendingDestinationRef.current = destination;
        flushPendingNavigation();
      }
    });

    return () => {
      tokenSub.remove();
      responseSub.remove();
    };
  }, [isAuthenticated, queryClient]);
}

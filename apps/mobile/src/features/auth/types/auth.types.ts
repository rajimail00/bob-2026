export type UserRole = "client" | "worker" | "admin";
export type Locale = "en" | "de" | "es" | "fr";
export type SubscriptionTier = "free" | "pro" | "unlimited";
export type SavedAddressSlot = "home" | "work" | "other";

export interface SavedAddress {
  slot: string;
  label: string;
  address: string;
  addressDetails: string;
  location: { lat: number; lng: number };
}

export interface NotificationPreferences {
  newApplicant: boolean;
  newMessage: boolean;
  offers: boolean;
  applicationUpdates: boolean;
  jobStatusChanges: boolean;
  jobEdits: boolean;
  cancellations: boolean;
  completions: boolean;
  jobWon: boolean;
}

export type EditableNotificationPreference = Exclude<keyof NotificationPreferences, "jobWon">;

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  status: "active" | "banned" | "deleted";
  locale: Locale;
  firstName?: string;
  lastName?: string;
  photoUrl?: string;
  phone?: string;
  bio?: string;
  rating: { average: number; count: number };
  workerProfile?: {
    categories: string[];
    serviceHours: "standard" | "24h";
    completedJobsCount: number;
  };
  notificationPrefs: NotificationPreferences;
  savedAddresses: SavedAddress[];
  subscriptionTier: SubscriptionTier;
  isEmailVerified: boolean;
  createdAt: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

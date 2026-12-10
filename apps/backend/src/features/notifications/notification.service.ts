import { AppError } from "../../lib/errors.js";
import { sendPushNotification } from "../../lib/push.js";
import { emitToUser } from "../../lib/realtime.js";
import type { ClientSession } from "mongoose";
import { authRepository } from "../auth/auth.repository.js";
import { normalizeNotificationPreferences, type Locale } from "../auth/auth.model.js";
import type { NotificationData, NotificationDocument, NotificationType } from "./notification.model.js";
import { notificationRepository } from "./notification.repository.js";

const PUSH_MESSAGES: Record<Locale, Record<NotificationType, string>> = {
  en: {
    new_application: "A worker applied to your job",
    offer_received: "You received a job offer",
    offer_accepted: "Your job offer was accepted",
    offer_declined: "Your job offer was declined",
    application_rejected: "Your application was not selected",
    job_cancelled: "A job was cancelled",
    job_completed: "A job was marked complete",
    new_message: "You received a new message",
    job_updated: "A job was updated",
    job_expired: "A job expired",
    job_reposted: "A job was reposted",
  },
  de: {
    new_application: "Eine Arbeitskraft hat sich auf deinen Auftrag beworben",
    offer_received: "Du hast ein Auftragsangebot erhalten",
    offer_accepted: "Dein Auftragsangebot wurde angenommen",
    offer_declined: "Dein Auftragsangebot wurde abgelehnt",
    application_rejected: "Deine Bewerbung wurde nicht ausgewählt",
    job_cancelled: "Ein Auftrag wurde storniert",
    job_completed: "Ein Auftrag wurde abgeschlossen",
    new_message: "Du hast eine neue Nachricht erhalten",
    job_updated: "Ein Auftrag wurde aktualisiert",
    job_expired: "Ein Auftrag ist abgelaufen",
    job_reposted: "Ein Auftrag wurde erneut eingestellt",
  },
  es: {
    new_application: "Un profesional solicitó tu encargo",
    offer_received: "Recibiste una oferta de trabajo",
    offer_accepted: "Tu oferta de trabajo fue aceptada",
    offer_declined: "Tu oferta de trabajo fue rechazada",
    application_rejected: "Tu solicitud no fue seleccionada",
    job_cancelled: "Se canceló un encargo",
    job_completed: "Se completó un encargo",
    new_message: "Recibiste un mensaje nuevo",
    job_updated: "Se actualizó un encargo",
    job_expired: "Caducó un encargo",
    job_reposted: "Se volvió a publicar un encargo",
  },
  fr: {
    new_application: "Un prestataire a postulé à votre mission",
    offer_received: "Vous avez reçu une offre de mission",
    offer_accepted: "Votre offre de mission a été acceptée",
    offer_declined: "Votre offre de mission a été refusée",
    application_rejected: "Votre candidature n'a pas été retenue",
    job_cancelled: "Une mission a été annulée",
    job_completed: "Une mission a été marquée comme terminée",
    new_message: "Vous avez reçu un nouveau message",
    job_updated: "Une mission a été mise à jour",
    job_expired: "Une mission a expiré",
    job_reposted: "Une mission a été republiée",
  },
};

function buildPushData(notification: NotificationDocument): Record<string, string> {
  const payload: Record<string, string> = {
    notificationId: notification._id.toString(),
    type: notification.type,
  };
  const data = notification.data;
  if (data?.jobId) payload.jobId = data.jobId;
  if (data?.originalJobId) payload.originalJobId = data.originalJobId;
  if (data?.applicationId) payload.applicationId = data.applicationId;
  if (data?.workerId) payload.workerId = data.workerId;
  if (data?.messageId) payload.messageId = data.messageId;
  return payload;
}

const LEGACY_EVENT_BY_TYPE: Partial<Record<NotificationType, string>> = {
  new_application: "application:new",
  offer_received: "application:offered",
  offer_accepted: "application:accepted",
  offer_declined: "application:declined",
  application_rejected: "application:rejected",
  job_cancelled: "job:cancelled",
  job_completed: "job:completed",
  new_message: "message:notify",
  job_updated: "job:updated",
  job_expired: "job:expired",
  job_reposted: "job:reposted",
};

export interface CreateNotificationInput {
  recipientId: string;
  type: NotificationType;
  data?: NotificationData;
  /** Optional full payload for the pre-existing lifecycle Socket.IO event. */
  realtimePayload?: unknown;
}

export async function createNotificationRecord(
  input: Omit<CreateNotificationInput, "realtimePayload">,
  session?: ClientSession
) {
  const notification = await notificationRepository.create({
    recipientId: input.recipientId,
    type: input.type,
    data: input.data,
  }, session);

  return notification;
}

export async function emitCommittedNotification(
  notification: NotificationDocument,
  realtimePayload?: unknown
) {
  const recipientId = notification.recipientId.toString();
  const type = notification.type as NotificationType;

  // Persistence is the source of truth. Preferences affect live delivery, never in-app history.
  let recipient;
  try {
    recipient = await authRepository.findByIdWithPushTokens(recipientId);
  } catch {
    // A delivery-preference lookup must not turn a persisted lifecycle action into a failed request.
    return notification;
  }
  if (!recipient || recipient.status !== "active") return notification;

  const preferences = normalizeNotificationPreferences(recipient.notificationPrefs);
  if (!isRealtimeDeliveryEnabled(type, preferences)) return notification;

  emitToUser(recipientId, "notification:new", notification);

  const legacyEvent = LEGACY_EVENT_BY_TYPE[type];
  if (legacyEvent) {
    emitToUser(recipientId, legacyEvent, realtimePayload ?? notification.data ?? {});
  }

  const pushTokens = recipient.pushTokens ?? [];
  if (pushTokens.length > 0) {
    const locale = (recipient.locale in PUSH_MESSAGES ? recipient.locale : "en") as Locale;
    try {
      const result = await sendPushNotification({
        tokens: pushTokens,
        title: "BOB",
        body: PUSH_MESSAGES[locale][type],
        data: buildPushData(notification),
      });
      if (result.invalidTokens.length > 0) {
        await authRepository.removePushTokens(recipientId, result.invalidTokens);
      }
    } catch (error) {
      console.error("[push] delivery failed", error instanceof Error ? error.message : "unknown error");
    }
  }

  return notification;
}

export async function createNotification(input: CreateNotificationInput) {
  const notification = await createNotificationRecord(input);
  await emitCommittedNotification(notification, input.realtimePayload);
  return notification;
}

function isRealtimeDeliveryEnabled(
  type: NotificationType,
  preferences: ReturnType<typeof normalizeNotificationPreferences>
) {
  switch (type) {
    case "new_application":
      return preferences.newApplicant;
    case "new_message":
      return preferences.newMessage;
    case "offer_received":
      return preferences.offers;
    case "offer_accepted":
    case "offer_declined":
    case "application_rejected":
      return preferences.applicationUpdates;
    case "job_cancelled":
      return preferences.cancellations;
    case "job_completed":
      return preferences.completions;
    case "job_updated":
    case "job_reposted":
      return preferences.jobEdits;
    case "job_expired":
      return preferences.jobStatusChanges;
  }
}

export const notificationService = {
  createNotification,

  list(recipientId: string, page: number, pageSize: number) {
    return notificationRepository.listForRecipient(recipientId, page, pageSize);
  },

  async markRead(id: string, recipientId: string) {
    const notification = await notificationRepository.markRead(id, recipientId);
    if (!notification) throw AppError.notFound("Notification not found.");
    return notification;
  },

  async markAllRead(recipientId: string) {
    const result = await notificationRepository.markAllRead(recipientId);
    return { modifiedCount: result.modifiedCount };
  },
};

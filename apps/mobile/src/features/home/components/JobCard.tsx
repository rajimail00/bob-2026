import { Ionicons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView } from "expo-video";
import { useTranslation } from "react-i18next";
import { Image } from "react-native";
import { XStack, YStack } from "tamagui";
import { Card } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/StatusPill";
import { Text } from "@/components/ui/Text";
import { color } from "@/design/tokens";
import type { SupportedLocale } from "@/lib/i18n";
import { getCategoryIcon } from "../constants/categoryIcons";
import type { Job } from "../types/job.types";

function formatDay(iso: string, locale: string, todayLabel: string) {
  const date = new Date(iso);
  const isToday = date.toDateString() === new Date().toDateString();
  if (isToday) return todayLabel;
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short" }).format(date);
}

function formatTime(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function formatBudget(amount: number, locale: string) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

const STATUS_TONE = {
  draft: "neutral",
  active: "active",
  offer_pending: "brand",
  assigned: "brand",
  completed: "neutral",
  cancelled: "danger",
  expired: "neutral",
} as const;

function JobCardVideoThumbnail({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);

  return (
    <VideoView
      player={player}
      style={{ width: "100%", height: 140, backgroundColor: "#111" }}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

interface JobCardBadge {
  icon: keyof typeof Ionicons.glyphMap;
  count: number;
  showZero?: boolean;
  accessibilityLabel?: string;
  placement?: "overlay-top-left" | "footer-bottom-right";
}

interface JobCardProps {
  job: Job;
  onPress?: () => void;
  distance?: string;
  onDelete?: () => void;
  isDeleting?: boolean;
  softTitle?: boolean;
  /** Optional count badge. It can overlay media or sit in the card footer when the surrounding
   * screen needs to keep the title and metadata clear. */
  badge?: JobCardBadge;
}

/** The compact, icon-row job card used in every list/map/grid context. Full detail lives on
 * the job detail screen — this card is deliberately minimal. */
export function JobCard({ job, onPress, distance, onDelete, isDeleting, softTitle = false, badge }: JobCardProps) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.slice(0, 2) as SupportedLocale) || "en";
  const thumbnail = job.media?.[0];
  const showBadge = Boolean(badge && (badge.count > 0 || badge.showZero));

  const renderBadge = (floating: boolean) => badge ? (
    <XStack
      position={floating ? "absolute" : undefined}
      top={floating ? "$3" : undefined}
      left={floating ? "$3" : undefined}
      alignSelf={floating ? undefined : "flex-end"}
      minWidth={44}
      height={32}
      borderRadius="$pill"
      paddingHorizontal="$2"
      backgroundColor="$brand50"
      borderWidth={1}
      borderColor="$brand200"
      alignItems="center"
      justifyContent="center"
      gap="$1"
      shadowColor="#000"
      shadowOpacity={0.1}
      shadowRadius={4}
      accessibilityRole="text"
      accessibilityLabel={badge.accessibilityLabel}
    >
      <Ionicons name={badge.icon} size={15} color={color.brand600} />
      <Text variant="small" fontWeight="700" color="$brand800">
        {badge.count}
      </Text>
    </XStack>
  ) : null;

  return (
    <Card elevated pressStyle={{ opacity: 0.9 }} onPress={onPress} accessibilityRole="button" padding={0} overflow="hidden">
      {thumbnail ? (
        <YStack position="relative">
          {thumbnail.type === "video" ? (
            <JobCardVideoThumbnail uri={thumbnail.url} />
          ) : (
            <Image source={{ uri: thumbnail.url }} style={{ width: "100%", height: 140 }} />
          )}
          {thumbnail.type === "video" ? (
            <XStack
              position="absolute"
              top={0}
              left={0}
              right={0}
              bottom={0}
              alignItems="center"
              justifyContent="center"
              backgroundColor="rgba(0,0,0,0.15)"
            >
              <Ionicons name="play-circle" size={40} color="white" />
            </XStack>
          ) : null}
        </YStack>
      ) : null}

      {showBadge && badge?.placement !== "footer-bottom-right" ? renderBadge(true) : null}

      {onDelete ? (
        <XStack
          position="absolute"
          top="$2"
          right="$2"
          width={28}
          height={28}
          borderRadius={14}
          backgroundColor="$backgroundStrong"
          alignItems="center"
          justifyContent="center"
          onPress={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          accessibilityRole="button"
          accessibilityLabel={t("orders.deleteAction")}
        >
          {isDeleting ? null : <Ionicons name="trash-outline" size={14} color="#C1554B" />}
        </XStack>
      ) : null}

      <YStack padding="$3" gap="$2">
        <XStack justifyContent="space-between" alignItems="flex-start" gap="$2">
          <Text variant="h4" fontWeight="700" color={softTitle ? "$neutral700" : "$color"} flex={1} numberOfLines={2}>
            {job.title}
          </Text>
          <XStack alignItems="center" gap="$1.5">
            {job.isEmergency ? <StatusPill label={t("jobs.urgent")} tone="danger" /> : null}
            <StatusPill label={t(`jobs.status.${job.status}`)} tone={STATUS_TONE[job.status]} />
          </XStack>
        </XStack>

        <XStack flexWrap="wrap" gap="$3" alignItems="center">
          <IconLabel
            icon={getCategoryIcon(job.categoryId.slug)}
            label={job.categoryId.name[locale] || job.categoryId.name.en}
          />
          <IconLabel icon="calendar-outline" label={formatDay(job.date, locale, t("jobs.today"))} />
          <IconLabel icon="time-outline" label={formatTime(job.date, locale)} />
          {distance ? <IconLabel icon="location-outline" label={distance} /> : null}
          <IconLabel icon="pricetag-outline" label={formatBudget(job.budget, locale)} />
          <IconLabel icon="person-outline" label={String(job.peopleNeeded)} />
        </XStack>

        {showBadge && badge?.placement === "footer-bottom-right" ? (
          <XStack alignItems="flex-end" gap="$2">
            <Text variant="body" muted numberOfLines={2} flex={1}>
              {job.description}
            </Text>
            {renderBadge(false)}
          </XStack>
        ) : (
          <Text variant="body" muted numberOfLines={2}>
            {job.description}
          </Text>
        )}
      </YStack>
    </Card>
  );
}

function IconLabel({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label?: string }) {
  return (
    <XStack alignItems="center" gap="$1">
      <Ionicons name={icon} size={14} color="#4F8266" />
      {label ? (
        <Text variant="caption" fontWeight="600">
          {label}
        </Text>
      ) : null}
    </XStack>
  );
}

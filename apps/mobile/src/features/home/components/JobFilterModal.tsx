import Slider from "@react-native-community/slider";
import { useTranslation } from "react-i18next";
import { Modal, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { Button } from "@/components/ui/Button";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { Text } from "@/components/ui/Text";
import type { SupportedLocale } from "@/lib/i18n";
import { CategoryTile } from "./CategoryTile";
import type { Category } from "../types/job.types";

const MAX_BUDGET = 1000;
const MAX_PEOPLE = 15;

export interface JobFilters {
  categoryIds: string[];
  minBudget: number;
  maxBudget: number;
  peopleNeeded: number | null;
  emergencyOnly: boolean;
}

interface JobFilterModalProps {
  visible: boolean;
  onClose: () => void;
  categories: Category[];
  filters: JobFilters;
  onChange: (filters: JobFilters) => void;
  onClear: () => void;
}

export function JobFilterModal({ visible, onClose, categories, filters, onChange, onClear }: JobFilterModalProps) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.slice(0, 2) as SupportedLocale) || "en";
  const formatBudget = (value: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(value);

  const toggleCategory = (categoryId: string) => {
    const isSelected = filters.categoryIds.includes(categoryId);
    onChange({
      ...filters,
      categoryIds: isSelected
        ? filters.categoryIds.filter((id) => id !== categoryId)
        : [...filters.categoryIds, categoryId],
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <YStack flex={1} justifyContent="flex-end" backgroundColor="rgba(0,0,0,0.35)">
        <SafeAreaView edges={["bottom"]} style={{ backgroundColor: "white", borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "85%" }}>
          <XStack justifyContent="space-between" alignItems="center" padding="$4" paddingBottom="$2">
            <Text variant="h3">{t("filters.title")}</Text>
            <Text
              variant="body"
              color="$primary"
              onPress={onClose}
              role="button"
              aria-label={t("filters.done")}
            >
              {t("filters.done")}
            </Text>
          </XStack>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 20 }}>
            <YStack gap="$3">
              <Text variant="label">{t("filters.category")}</Text>
              <XStack flexWrap="wrap" gap="$2">
                {categories.map((category) => (
                  <CategoryTile
                    key={category._id}
                    category={category}
                    label={category.name[locale] ?? category.name.en}
                    isSelected={filters.categoryIds.includes(category._id)}
                    onPress={() => toggleCategory(category._id)}
                  />
                ))}
              </XStack>
            </YStack>

            <YStack gap="$3" marginTop="$5">
              <XStack justifyContent="space-between">
                <Text variant="label">{t("filters.budget")}</Text>
                <Text variant="caption">
                  {formatBudget(filters.minBudget)} – {formatBudget(filters.maxBudget)}
                </Text>
              </XStack>
              <YStack gap="$1">
                <Text variant="caption" muted>
                  {t("filters.min")}
                </Text>
                <Slider
                  minimumValue={0}
                  maximumValue={MAX_BUDGET}
                  step={5}
                  value={filters.minBudget}
                  onSlidingComplete={(v) => onChange({ ...filters, minBudget: Math.min(v, filters.maxBudget) })}
                  minimumTrackTintColor="#4F8266"
                  maximumTrackTintColor="#DDE3DA"
                  thumbTintColor="#4F8266"
                />
              </YStack>
              <YStack gap="$1">
                <Text variant="caption" muted>
                  {t("filters.max")}
                </Text>
                <Slider
                  minimumValue={0}
                  maximumValue={MAX_BUDGET}
                  step={5}
                  value={filters.maxBudget}
                  onSlidingComplete={(v) => onChange({ ...filters, maxBudget: Math.max(v, filters.minBudget) })}
                  minimumTrackTintColor="#4F8266"
                  maximumTrackTintColor="#DDE3DA"
                  thumbTintColor="#4F8266"
                />
              </YStack>
            </YStack>

            <YStack gap="$2" marginTop="$5">
              <Text variant="label">{t("filters.peopleNeeded")}</Text>
              <NumberStepper
                value={filters.peopleNeeded ?? 1}
                onChange={(v) => onChange({ ...filters, peopleNeeded: v })}
                min={1}
                max={MAX_PEOPLE}
              />
            </YStack>

            <XStack
              marginTop="$5"
              justifyContent="space-between"
              alignItems="center"
              onPress={() => onChange({ ...filters, emergencyOnly: !filters.emergencyOnly })}
              accessibilityRole="switch"
              accessibilityLabel={t("filters.emergencyOnly")}
              accessibilityState={{ checked: filters.emergencyOnly }}
            >
              <Text variant="label">{t("filters.emergencyOnly")}</Text>
              <XStack
                width={48}
                height={28}
                borderRadius={14}
                backgroundColor={filters.emergencyOnly ? "$primary" : "$neutral200"}
                padding={2}
                justifyContent={filters.emergencyOnly ? "flex-end" : "flex-start"}
              >
                <YStack width={24} height={24} borderRadius={12} backgroundColor="$backgroundStrong" />
              </XStack>
            </XStack>

            <Button variant="destructive" onPress={onClear} marginTop="$5">
              {t("filters.clear")}
            </Button>
          </ScrollView>
        </SafeAreaView>
      </YStack>
    </Modal>
  );
}

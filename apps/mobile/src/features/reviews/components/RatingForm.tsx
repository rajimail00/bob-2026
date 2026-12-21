import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { Alert } from "react-native";
import { StackActions, useNavigation, type NavigationProp, type ParamListBase } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getApiErrorId, getApiErrorMessage } from "@/lib/apiClient";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useCreateReview } from "../hooks/useReviews";

interface RatingFormProps {
  jobId: string;
  onDone: () => void;
}

export function RatingForm({ jobId, onDone }: RatingFormProps) {
  const { t } = useTranslation();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const reviewedKey = ["review-submitted", userId, jobId];
  const [alreadyReviewed, setAlreadyReviewed] = useState(() => Boolean(queryClient.getQueryData(reviewedKey)));
  const submitting = useRef(false);
  const createReview = useCreateReview(jobId);

  const onSubmit = async () => {
    if (submitting.current || createReview.isPending || alreadyReviewed || stars === 0) return;
    submitting.current = true;
    setError(null);
    try {
      await createReview.mutateAsync({ stars, comment: comment.trim() || undefined });
      queryClient.setQueryData(reviewedKey, true);
      setAlreadyReviewed(true);
      onDone();
      const tabs = navigation.getParent();
      if (tabs) {
        navigation.dispatch(StackActions.popToTop());
        tabs.navigate("Home", { screen: "HomeList" });
      }
      Alert.alert(t("reviews.thanks", { defaultValue: "Thanks for the feedback!" }));
    } catch (err) {
      if (getApiErrorId(err) === "REVIEW_DUPLICATE") {
        queryClient.setQueryData(reviewedKey, true);
        setAlreadyReviewed(true);
      } else {
        setError(getApiErrorMessage(err, t("reviews.error")));
      }
    } finally {
      submitting.current = false;
    }
  };

  if (alreadyReviewed) return <Text variant="body" muted>{t("reviews.thanks", { defaultValue: "Thanks for the feedback!" })}</Text>;

  return (
    <YStack gap="$3">
      <Text variant="h4">{t("reviews.title")}</Text>
      <XStack gap="$2">
        {[1, 2, 3, 4, 5].map((value) => (
          <XStack key={value} onPress={() => setStars(value)} role="button" aria-label={t("reviews.starLabel", { count: value })}>
            <Ionicons name={value <= stars ? "star" : "star-outline"} size={32} color="#4F8266" />
          </XStack>
        ))}
      </XStack>
      <Input
        placeholder={t("reviews.placeholder")}
        accessibilityLabel={t("reviews.placeholder")}
        value={comment}
        onChangeText={setComment}
        multiline
        numberOfLines={3}
        style={{ height: 80, textAlignVertical: "top" }}
      />
      {error ? (
        <Text variant="small" color="$danger">
          {error}
        </Text>
      ) : null}
      <Button onPress={onSubmit} loading={createReview.isPending} disabled={stars === 0 || createReview.isPending} fullWidth>
        {t("reviews.submit")}
      </Button>
    </YStack>
  );
}

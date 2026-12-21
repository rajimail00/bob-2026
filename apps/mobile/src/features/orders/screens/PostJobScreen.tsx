import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  findNodeHandle,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  type TextInput,
  View,
} from "react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { Button } from "@/components/ui/Button";
import { CustomerHeader } from "@/components/layout/CustomerHeader";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { KeyboardScrollContext } from "@/components/ui/KeyboardScrollContext";
import { Screen } from "@/components/ui/Screen";
import { Text } from "@/components/ui/Text";
import { LoadingState } from "@/components/ui/states/LoadingState";
import { ErrorState } from "@/components/ui/states/ErrorState";
import { CategoryTile } from "@/features/home/components/CategoryTile";
import { IconValue } from "@/features/home/components/IconValue";
import { MediaCarousel } from "@/features/home/components/MediaCarousel";
import {
  useCategories,
  useCreateJob,
  useJob,
  useRepostJob,
  useUpdateJob,
} from "@/features/home/hooks/useJobs";
import type { UploadedMedia } from "@/features/media/api/media.api";
import { color } from "@/design/tokens";
import { getApiErrorMessage } from "@/lib/apiClient";
import type { SupportedLocale } from "@/lib/i18n";
import { useCurrentLocation } from "@/lib/useCurrentLocation";
import { formatDisplayDate } from "@/lib/displayDate";
import type { OrdersStackParamList } from "@/navigation/types";
import { useAuthStore } from "@/features/auth/store/authStore";
import type { SavedAddress } from "@/features/auth/types/auth.types";
import { LocationPickerMap } from "../components/LocationPickerMap";
import { searchPrecisePlace } from "../api/location.api";
import { MediaPicker } from "../components/MediaPicker";
import { SavedAddressPickerSheet } from "../components/SavedAddressPickerSheet";
import { StepDots } from "../components/StepDots";
import {
  postJobSchema,
  validateJobSchedule,
  type PostJobFormValues,
  type ScheduleValidationError,
} from "../validation/postJob.schema";
import {
  buildJobMutationInput,
  canSubmitRepost,
  combineJobAddress,
  getEditJobFormState,
  getRepostJobDetailParams,
  getRepostJobFormState,
} from "../utils/jobForm";

const STEP_COUNT = 5;
const MAX_PEOPLE = 15;
const RECURRENCE_OPTIONS = ["none", "daily", "weekly", "monthly"] as const;
const PAYMENT_OPTIONS = ["cash", "paypal", "both"] as const;
const DATE_PICKER_BRAND_COLOR = color.brand500;
const DATE_PICKER_DAY_SIZE = 36;
const HOUR_OPTIONS = Array.from({ length: 12 }, (_, index) => String(index + 1));
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, "0"));
const MERIDIEM_OPTIONS = ["AM", "PM"] as const;
const TIME_PICKER_CLOCK_SIZE = 260;
const TIME_PICKER_CLOCK_CENTER = TIME_PICKER_CLOCK_SIZE / 2;
const TIME_PICKER_CLOCK_RADIUS = 108;
const TIME_PICKER_CLOCK_NUMBER_SIZE = 50;
const TIME_PICKER_HAND_LENGTH = 88;

interface PostJobScreenProps {
  route?: { name?: string; params?: { jobId?: string } };
}

export function PostJobScreen({ route }: PostJobScreenProps = {}) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.slice(0, 2) as SupportedLocale) || "en";
  const navigation = useNavigation<NativeStackNavigationProp<OrdersStackParamList>>();
  const jobId = route?.params?.jobId;
  const isRepostMode = route?.name === "RepostJob";
  const isEditMode = Boolean(jobId) && !isRepostMode;
  const isExistingJobMode = Boolean(jobId);
  const categoriesQuery = useCategories();
  const createJob = useCreateJob();
  const updateJob = useUpdateJob(jobId ?? "");
  const repostJob = useRepostJob(jobId ?? "");
  const jobQuery = useJob(jobId);
  // Edit/repost modes start from persisted coordinates and never substitute the phone's
  // current location. The Provider can still move the map intentionally.
  const currentLocation = useCurrentLocation(!isExistingJobMode);
  const savedAddresses = useAuthStore((state) => state.user?.savedAddresses ?? []);
  const [editLocation, setEditLocation] = useState<
    | { status: "loading" }
    | { status: "granted"; coords: { lng: number; lat: number } }
    | { status: "denied" }
  >({ status: "loading" });
  const location = isExistingJobMode ? editLocation : currentLocation.location;
  const setLocation = isExistingJobMode ? setEditLocation : currentLocation.setLocation;
  const requestLocation = currentLocation.requestLocation;
  const initializedEditJobId = useRef<string | null>(null);
  const submitInFlight = useRef(false);
  const formScrollRef = useRef<ScrollView>(null);
  const formFieldOffsets = useRef({ description: 0, schedule: 0, address: 0, addressDetails: 0, budget: 0 });
  const formScrollOffset = useRef(0);
  const pendingMediaScrollRestore = useRef<number | null>(null);
  const focusScrollTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [step, setStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const [media, setMedia] = useState<UploadedMedia[]>([]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickedCustomDate, setPickedCustomDate] = useState(false);
  const [draftDate, setDraftDate] = useState(new Date());
  const [datePickerMonth, setDatePickerMonth] = useState(startOfMonth(new Date()));
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [draftTime, setDraftTime] = useState(new Date());
  const [hasSelectedDate, setHasSelectedDate] = useState(false);
  const [hasSelectedTime, setHasSelectedTime] = useState(false);
  const [scheduleError, setScheduleError] = useState<ScheduleValidationError | null>(null);
  const [locationValidationError, setLocationValidationError] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [savedAddressPickerOpen, setSavedAddressPickerOpen] = useState(false);

  const {
    control,
    handleSubmit,
    trigger,
    watch,
    reset,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<PostJobFormValues>({
    resolver: zodResolver(postJobSchema),
    defaultValues: {
      categoryId: "",
      title: "",
      description: "",
      address: "",
      addressDetails: "",
      date: new Date(),
      peopleNeeded: 1,
      budget: 0,
      recurrence: "none",
      isEmergency: false,
      paymentPreference: "cash",
    },
  });

  const values = watch();
  const selectedCategory = categoriesQuery.data?.find((category) => category._id === values.categoryId);

  const useSavedAddress = (saved: SavedAddress) => {
    setLocation({ status: "granted", coords: saved.location });
    setValue("address", saved.address, { shouldDirty: true, shouldValidate: true });
    setValue("addressDetails", saved.addressDetails ?? "", { shouldDirty: true, shouldValidate: true });
    setLocationValidationError(false);
    clearErrors(["address", "addressDetails"]);
  };

  const scrollFocusedInput = useCallback((input: TextInput | null) => {
    if (!input) return;
    if (focusScrollTimeout.current) clearTimeout(focusScrollTimeout.current);
    focusScrollTimeout.current = setTimeout(
      () => {
        const inputHandle = findNodeHandle(input);
        if (inputHandle === null) return;
        formScrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(inputHandle, 32, true);
      },
      Platform.OS === "ios" ? 250 : 300
    );
  }, []);

  const scrollFieldIntoView = (field: keyof typeof formFieldOffsets.current) => {
    if (focusScrollTimeout.current) clearTimeout(focusScrollTimeout.current);
    focusScrollTimeout.current = setTimeout(() => {
      formScrollRef.current?.scrollTo({
        y: Math.max(0, formFieldOffsets.current[field] - 16),
        animated: true,
      });
    }, Platform.OS === "ios" ? 250 : 300);
  };

  const scrollAddressIntoView = () => scrollFieldIntoView("address");

  const showScheduleError = (error: ScheduleValidationError) => {
    setScheduleError(error);
    scrollFieldIntoView("schedule");
  };

  const handleMediaChange = useCallback((nextMedia: UploadedMedia[]) => {
    pendingMediaScrollRestore.current = formScrollOffset.current;
    setMedia(nextMedia);
  }, []);

  useEffect(
    () => () => {
      if (focusScrollTimeout.current) clearTimeout(focusScrollTimeout.current);
    },
    []
  );

  useEffect(() => {
    const showSubscription = Keyboard.addListener("keyboardDidShow", () => {
      setIsKeyboardVisible(true);
    });
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () => {
      setIsKeyboardVisible(false);
    });
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!isExistingJobMode || !jobId || !jobQuery.data || initializedEditJobId.current === jobId) {
      return;
    }

    const initial = isRepostMode
      ? getRepostJobFormState(jobQuery.data)
      : getEditJobFormState(jobQuery.data);
    reset(initial.values);
    setMedia(initial.media);
    setEditLocation({ status: "granted", coords: initial.location });
    setDraftDate(initial.values.date);
    setDraftTime(initial.values.date);
    setDatePickerMonth(startOfMonth(initial.values.date));
    setHasSelectedDate(!isRepostMode);
    setHasSelectedTime(!isRepostMode);
    setScheduleError(null);
    setLocationValidationError(false);
    initializedEditJobId.current = jobId;
  }, [isExistingJobMode, isRepostMode, jobId, jobQuery.data, reset]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("blur", () => {
      setStep(0);
      setSubmitError(null);
      setPublished(false);
      setMedia([]);
      setEditLocation({ status: "loading" });
      setHasSelectedDate(false);
      setHasSelectedTime(false);
      setScheduleError(null);
      setLocationValidationError(false);
      submitInFlight.current = false;
      initializedEditJobId.current = null;
      reset();
    });
    return unsubscribe;
  }, [navigation, reset]);

  const STEP_FIELDS: (keyof PostJobFormValues)[][] = [
    ["categoryId"],
    ["title", "description"],
    ["address", "addressDetails", "peopleNeeded", "budget"],
    ["recurrence", "paymentPreference"],
    [],
  ];

  const goNext = async () => {
    if (step === 2) {
      const scheduleValidationError = validateJobSchedule(values.date, hasSelectedDate, hasSelectedTime);
      const locationMissing = location.status !== "granted";
      setScheduleError(scheduleValidationError);
      setLocationValidationError(locationMissing);
      const fieldsValid = await trigger(STEP_FIELDS[step]);
      if (scheduleValidationError || locationMissing || !fieldsValid) {
        setSubmitError(null);
        if (scheduleValidationError) scrollFieldIntoView("schedule");
        else if (locationMissing || !values.address.trim()) scrollFieldIntoView("address");
        else if (values.budget <= 0) scrollFieldIntoView("budget");
        return;
      }
      setScheduleError(null);
      setLocationValidationError(false);
      setSubmitError(null);
      setStep((s) => Math.min(s + 1, STEP_COUNT - 1));
      return;
    }
    const isValid = await trigger(STEP_FIELDS[step]);
    if (isValid) {
      setScheduleError(null);
      setSubmitError(null);
      setStep((s) => Math.min(s + 1, STEP_COUNT - 1));
    }
  };
  const goBack = () => {
    clearErrors();
    setSubmitError(null);
    setScheduleError(null);
    setLocationValidationError(false);
    setStep((s) => Math.max(s - 1, 0));
  };

  const openDatePicker = () => {
    setPickedCustomDate(true);
    setValue("isEmergency", false, { shouldDirty: true });
    const date = values.date;
    setDraftDate(date);
    setDatePickerMonth(startOfMonth(date));
    setShowDatePicker(true);
  };

  const openTimePicker = () => {
    setDraftTime(values.date);
    setShowTimePicker(true);
  };

  const onSubmit = handleSubmit(async (formValues) => {
    setSubmitError(null);
    const scheduleValidationError = validateJobSchedule(
      formValues.date,
      hasSelectedDate,
      hasSelectedTime
    );
    if (scheduleValidationError) {
      setStep(2);
      setScheduleError(scheduleValidationError);
      setSubmitError(null);
      setTimeout(() => scrollFieldIntoView("schedule"), 0);
      return;
    }
    if (
      isRepostMode &&
      !canSubmitRepost(hasSelectedDate, repostJob.isPending)
    ) {
      if (repostJob.isPending) return;
      showScheduleError("required");
      return;
    }
    if (location.status !== "granted") {
      setStep(2);
      setLocationValidationError(true);
      setSubmitError(null);
      setTimeout(() => scrollFieldIntoView("address"), 0);
      return;
    }
    if (submitInFlight.current) return;
    submitInFlight.current = true;
    try {
      const input = buildJobMutationInput(formValues, media, location.coords);
      if (isRepostMode && jobId) {
        const newJob = await repostJob.mutateAsync(input);
        Alert.alert(t("jobReposting.success"));
        navigation.navigate("JobDetail", getRepostJobDetailParams(newJob));
      } else if (jobId) {
        await updateJob.mutateAsync(input);
        Alert.alert(t("jobEditing.successTitle"));
        // Return to an existing detail route when it is below this screen, or open the
        // edited detail when edit mode was entered from the Home tab.
        navigation.navigate("JobDetail", { jobId });
      } else {
        await createJob.mutateAsync(input);
        setPublished(true);
      }
    } catch (err) {
      setSubmitError(
        getApiErrorMessage(
          err,
          isRepostMode
            ? t("jobReposting.error")
            : isEditMode
              ? t("jobEditing.updateError")
              : t("common.genericError")
        )
      );
    } finally {
      submitInFlight.current = false;
    }
  });

  if (published) {
    return (
      <Screen padded={false} contentGap="$0" safeAreaEdges={["top", "left", "right"]}>
        <CustomerHeader title={t("navigation.post")} />
        <YStack flex={1} padding="$4" alignItems="center" justifyContent="center" gap="$4">
          <Text variant="h2" textAlign="center">
            {t("postJob.successTitle")}
          </Text>
          <Button
            onPress={() => {
              setPublished(false);
              setStep(0);
              setMedia([]);
              setHasSelectedDate(false);
              setHasSelectedTime(false);
              setScheduleError(null);
              setLocationValidationError(false);
              clearErrors();
              reset();
            }}
          >
            {t("postJob.postAnother")}
          </Button>
        </YStack>
      </Screen>
    );
  }

  if (categoriesQuery.isLoading || (isExistingJobMode && jobQuery.isLoading)) {
    return isExistingJobMode ? (
      <LoadingState label={t("common.loading")} />
    ) : (
      <Screen padded={false} contentGap="$0" safeAreaEdges={["top", "left", "right"]}>
        <CustomerHeader title={t("navigation.post")} />
        <LoadingState label={t("common.loading")} />
      </Screen>
    );
  }
  if (isExistingJobMode && (jobQuery.isError || !jobQuery.data)) {
    return (
      <ErrorState
        title={isRepostMode ? t("jobReposting.error") : t("jobEditing.updateError")}
        retryLabel={t("common.retry")}
        onRetry={() => jobQuery.refetch()}
      />
    );
  }

  const isTomorrow =
    new Date(values.date).toDateString() === new Date(Date.now() + 86400000).toDateString();
  const isCustomDate = !isTomorrow && new Date(values.date).toDateString() !== new Date().toDateString();

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
      {!isExistingJobMode ? <CustomerHeader title={t("navigation.post")} /> : null}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <YStack flex={1} backgroundColor="$background">
          <YStack paddingHorizontal="$4" paddingTop="$4">
            <StepDots total={STEP_COUNT} current={step} />
          </YStack>

          <KeyboardScrollContext.Provider value={scrollFocusedInput}>
            <ScrollView
              ref={formScrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={{
                padding: 16,
                paddingBottom: step === 1 || step === 2 ? 180 : 32,
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onScroll={(event) => {
                formScrollOffset.current = event.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={16}
              onContentSizeChange={() => {
                if (pendingMediaScrollRestore.current === null) return;
                const y = pendingMediaScrollRestore.current;
                pendingMediaScrollRestore.current = null;
                formScrollRef.current?.scrollTo({ y, animated: false });
              }}
            >
          <YStack gap="$5">
            {step === 0 ? (
              <YStack gap="$4">
                <Text variant="h3">{t("postJob.helpHeading")}</Text>
                <Controller
                  control={control}
                  name="categoryId"
                  render={({ field }) => (
                    <XStack flexWrap="wrap" gap="$2">
                      {(categoriesQuery.data ?? []).map((category) => (
                        <CategoryTile
                          key={category._id}
                          category={category}
                          label={category.name[locale] ?? category.name.en}
                          isSelected={field.value === category._id}
                          onPress={() => field.onChange(category._id)}
                        />
                      ))}
                    </XStack>
                  )}
                />
                {errors.categoryId ? (
                  <Text variant="small" color="$danger">
                    {t(errors.categoryId.message ?? "")}
                  </Text>
                ) : null}
              </YStack>
            ) : null}

            {step === 1 ? (
              <YStack gap="$4">
                <Text variant="h3">{t("postJob.describeHeading")}</Text>
                <YStack gap="$2">
                  <Text variant="label">{t("postJob.mediaOptional")}</Text>
                  <MediaPicker media={media} onChange={handleMediaChange} />
                </YStack>
                <View
                  onLayout={(event) => {
                    formFieldOffsets.current.description = event.nativeEvent.layout.y;
                  }}
                >
                  <Controller
                    control={control}
                    name="title"
                    render={({ field }) => (
                      <Input
                        label={t("postJob.titleLabel")}
                        value={field.value}
                        onChangeText={field.onChange}
                        onBlur={field.onBlur}
                        error={errors.title ? t(errors.title.message ?? "") : undefined}
                      />
                    )}
                  />
                </View>
                <View>
                  <Controller
                    control={control}
                    name="description"
                    render={({ field }) => (
                      <Input
                        label={t("postJob.descriptionOptionalLabel")}
                        value={field.value}
                        onChangeText={field.onChange}
                        onBlur={field.onBlur}
                        onFocus={() => scrollFieldIntoView("description")}
                        multiline
                        numberOfLines={4}
                        style={{ height: 110, textAlignVertical: "top" }}
                        error={errors.description ? t(errors.description.message ?? "") : undefined}
                      />
                    )}
                  />
                </View>
              </YStack>
            ) : null}

            {step === 2 ? (
              <YStack
                gap="$4"
                onLayout={(event) => {
                  formFieldOffsets.current.schedule = event.nativeEvent.layout.y;
                }}
              >
                <Text variant="h3">{t("postJob.whenWhereHeading")}</Text>
                {scheduleError ? (
                  <Text variant="small" color="$danger">
                    {t(`postJob.validation.schedule.${scheduleError}`)}
                  </Text>
                ) : null}
                <Card padding="$3" gap="$3">
                <YStack gap="$2">
                  <Text variant="h4">{t("postJob.dateTime", { defaultValue: "Date & Time" })}</Text>
                  <Text variant="small" muted>{t("postJob.whenHelp", { defaultValue: "When do you need help?" })}</Text>
                  <XStack gap={8} alignItems="stretch">
                    {(["today", "tomorrow"] as const).map((v) => {
                      const active = hasSelectedDate && !pickedCustomDate && (v === "tomorrow" ? isTomorrow : !isTomorrow && !isCustomDate);
                      return <Pressable key={v} onPress={() => {
                          const d = new Date(
                            Date.now() + (v === "tomorrow" ? 86400000 : 3600000)
                          );
                          setPickedCustomDate(false);
                          if (v === "tomorrow") setValue("isEmergency", false, { shouldDirty: true });
                          setValue("date", d);
                          setHasSelectedDate(true);
                          if (hasSelectedTime) {
                            setScheduleError(null);
                            setSubmitError(null);
                          }
                        }} accessibilityRole="button" accessibilityState={{ selected: active }} style={{ flex: 1, height: 54, paddingHorizontal: 6, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: active ? "#4F8266" : "#D1D5DB", borderRadius: 12, backgroundColor: active ? "#4F8266" : "white" }}><Text fontSize={13} color={active ? "white" : "#111827"} fontWeight="600" numberOfLines={1}>{t(`postJob.${v}`)}</Text><Text fontSize={11} color={active ? "white" : "#6B7280"}>{formatDisplayDate(new Date(Date.now() + (v === "tomorrow" ? 86400000 : 0)))}</Text></Pressable>;
                    })}
                    <Pressable onPress={openDatePicker} accessibilityRole="button" accessibilityState={{ selected: pickedCustomDate || isCustomDate }} style={{ flex: 1, height: 54, paddingHorizontal: 6, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: pickedCustomDate || isCustomDate ? "#4F8266" : "#D1D5DB", borderRadius: 12, backgroundColor: pickedCustomDate || isCustomDate ? "#4F8266" : "white" }}><XStack alignItems="center" gap="$1"><Ionicons name="calendar-outline" size={15} color={pickedCustomDate || isCustomDate ? "white" : "#111827"} /><Text fontSize={13} fontWeight="600" color={pickedCustomDate || isCustomDate ? "white" : "#111827"} numberOfLines={1}>{t("postJob.pickDate")}</Text></XStack><Text fontSize={11} color={pickedCustomDate || isCustomDate ? "white" : "#6B7280"} numberOfLines={1}>{isCustomDate ? formatDisplayDate(values.date) : t("postJob.chooseDate", { defaultValue: "Choose date" })}</Text></Pressable>
                  </XStack>
                  <BrandDatePicker
                    visible={showDatePicker}
                    locale={locale}
                    selectedDate={draftDate}
                    month={datePickerMonth}
                    minimumDate={new Date()}
                    onMonthChange={setDatePickerMonth}
                    onSelectDate={setDraftDate}
                    onCancel={() => setShowDatePicker(false)}
                    onConfirm={() => {
                      setValue("date", draftDate);
                      setHasSelectedDate(true);
                      if (hasSelectedTime) {
                        setScheduleError(null);
                        setSubmitError(null);
                      }
                      setShowDatePicker(false);
                    }}
                  />
                </YStack>

                {hasSelectedDate && !pickedCustomDate && !isTomorrow && !isCustomDate ? (
                  <Controller control={control} name="isEmergency" render={({ field }) => (
                    <XStack backgroundColor="#FEF2F2" borderWidth={1} borderColor="#FECACA" borderRadius={10} paddingHorizontal={12} paddingVertical={6} minHeight={44} marginTop={10} justifyContent="space-between" alignItems="center" gap="$2">
                      <XStack alignItems="center" gap="$2" flex={1}><Ionicons name="alert-circle-outline" size={20} color="#DC2626" /><Text fontSize={13} fontWeight="600" color="#111827" flexShrink={1}>{t("postJob.emergency")}</Text></XStack>
                      <Switch value={field.value} onValueChange={field.onChange} trackColor={{ false: "#D1D5DB", true: "#DC2626" }} thumbColor="#FFFFFF" accessibilityLabel={t("postJob.emergency")} />
                    </XStack>
                  )} />
                ) : null}

                <YStack gap="$2">
                  <XStack justifyContent="space-between" alignItems="center" marginTop={12} gap="$2"><XStack alignItems="center" gap="$2" flex={1}><Ionicons name="time-outline" size={19} color="#374151" /><Text fontSize={14} fontWeight="600" color="#111827">{t("postJob.timeLabel")}</Text></XStack>
                  <Pressable onPress={openTimePicker} accessibilityRole="button" style={{ height: 38, borderRadius: 10, borderWidth: 1, borderColor: "#D1D5DB", backgroundColor: "white", paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 6 }}><Text>{values.date.toLocaleTimeString(locale, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}</Text><Ionicons name="chevron-down" size={16} color="#374151" /></Pressable></XStack>
                  <XStack gap={6} marginTop={8}>
                    {([ { label: "Morning", hour: 9 }, { label: "Afternoon", hour: 14 }, { label: "Evening", hour: 18 } ] as const).map((preset) => (
                      <Pressable key={preset.hour} onPress={() => { const next = new Date(values.date); next.setHours(preset.hour, 0, 0, 0); setValue("date", next, { shouldDirty: true }); setHasSelectedTime(true); setScheduleError(null); setSubmitError(null); }} accessibilityRole="button" style={{ flex: 1, minWidth: 0, height: 32, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB", alignItems: "center", justifyContent: "center" }}><Text fontSize={10.5} numberOfLines={1}>{t(`postJob.timePreset.${preset.label.toLowerCase()}`, { defaultValue: preset.label })} {new Date(2000, 0, 1, preset.hour).toLocaleTimeString(locale, { hour: "numeric" })}</Text></Pressable>
                    ))}
                  </XStack>

                  <BrandTimePicker
                    visible={showTimePicker}
                    locale={locale}
                    selectedTime={draftTime}
                    onSelectTime={setDraftTime}
                    onCancel={() => setShowTimePicker(false)}
                    onConfirm={() => {
                      setValue("date", mergeDateWithTime(values.date, draftTime));
                      setHasSelectedTime(true);
                      if (hasSelectedDate) {
                        setScheduleError(null);
                        setSubmitError(null);
                      }
                      setShowTimePicker(false);
                    }}
                  />
                </YStack>
                </Card>

                <View
                  onLayout={(event) => {
                    formFieldOffsets.current.address = event.nativeEvent.layout.y;
                  }}
                >
                  <YStack gap="$2">
                    <Text variant="label">{t("postJob.locationHeading", { defaultValue: "Location" })}</Text>
                    <Pressable onPress={() => setSavedAddressPickerOpen(true)} accessibilityRole="button" style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: "#E6EFE9", borderWidth: 1, borderColor: "#C7DDCE" }}>
                      <Ionicons name="location-outline" size={16} color="#3D6B52" />
                      <Text variant="small" color="$primary">{t("savedAddresses.chooseSaved", { defaultValue: "Choose from saved addresses" })} →</Text>
                    </Pressable>
                    {location.status === "granted" ? (
                      <Controller
                        control={control}
                        name="address"
                        render={({ field }) => (
                          <LocationPickerMap
                            coords={location.status === "granted" ? location.coords : { lat: 0, lng: 0 }}
                            address={field.value}
                            precisePlaceSearch={searchPrecisePlace}
                            onSearchFocus={scrollAddressIntoView}
                            onLocationChange={({ coords, address }) => {
                              setLocation({ status: "granted", coords });
                              field.onChange(address);
                              setLocationValidationError(false);
                              if (address.trim()) clearErrors("address");
                            }}
                          />
                        )}
                      />
                    ) : (
                      <YStack gap="$2">
                        <Text variant="small" color="$danger">
                          {location.status === "denied"
                            ? t("postJob.locationOff")
                            : t("postJob.locationLoading")}
                        </Text>
                        {location.status === "denied" ? (
                          <Button variant="outline" onPress={() => void requestLocation()}>
                            {t("postJob.locationRetry")}
                          </Button>
                        ) : null}
                      </YStack>
                    )}
                    {errors.address ? (
                      <Text variant="small" color="$danger">
                        {t(errors.address.message ?? "")}
                      </Text>
                    ) : null}
                    {locationValidationError ? (
                      <Text variant="small" color="$danger">
                        {t("postJob.validation.location")}
                      </Text>
                    ) : null}
                  </YStack>
                </View>

                <View
                  onLayout={(event) => {
                    formFieldOffsets.current.addressDetails = event.nativeEvent.layout.y;
                  }}
                >
                  <Controller
                    control={control}
                    name="addressDetails"
                    render={({ field }) => (
                      <View>
                      <Input
                        placeholder={t("postJob.addressDetailsPlaceholder")}
                        accessibilityLabel={t("postJob.addressDetailsLabel")}
                        error={errors.addressDetails ? t(errors.addressDetails.message ?? "postJob.validation.addressDetailsRequired", { defaultValue: "Enter a house or flat number, floor, or landmark." }) : undefined}
                        style={{ paddingLeft: 42 }}
                        value={field.value ?? ""}
                        onChangeText={field.onChange}
                        onBlur={field.onBlur}
                        onFocus={() => scrollFieldIntoView("addressDetails")}
                        maxLength={200}
                      />
                      <View pointerEvents="none" style={{ position: "absolute", left: 14, top: 16 }}><Ionicons name="home-outline" size={20} color="#758078" /></View>
                      </View>
                    )}
                  />
                </View>

                <Text variant="label">{t("postJob.requirementsBudget", { defaultValue: "Requirements & Budget" })}</Text>
                <XStack alignItems="center" justifyContent="space-between" gap="$3">
                  <Text variant="body" flex={1}>{t("postJob.peopleNeeded")}</Text>
                  <Controller
                    control={control}
                    name="peopleNeeded"
                    render={({ field }) => (
                      <XStack alignItems="center" gap="$3">
                        <Pressable onPress={() => field.onChange(Math.max(1, field.value - 1))} disabled={field.value <= 1} accessibilityRole="button" accessibilityLabel={t("accessibility.decrease")} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: "#CBD5D1", alignItems: "center", justifyContent: "center", opacity: field.value <= 1 ? 0.45 : 1 }}><Ionicons name="remove" size={20} color="#4F8266" /></Pressable>
                        <Text variant="h4">{field.value}</Text>
                        <Pressable onPress={() => field.onChange(Math.min(MAX_PEOPLE, field.value + 1))} disabled={field.value >= MAX_PEOPLE} accessibilityRole="button" accessibilityLabel={t("accessibility.increase")} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#4F8266", alignItems: "center", justifyContent: "center", opacity: field.value >= MAX_PEOPLE ? 0.45 : 1 }}><Ionicons name="add" size={20} color="white" /></Pressable>
                      </XStack>
                    )}
                  />
                </XStack>

                <View
                  onLayout={(event) => {
                    formFieldOffsets.current.budget = event.nativeEvent.layout.y;
                  }}
                >
                  <Controller
                    control={control}
                    name="budget"
                    render={({ field }) => (
                      <XStack alignItems="center" gap="$3">
                      <Text variant="body" flex={1}>{t("postJob.budgetLabel")}</Text>
                      <YStack flex={1.25} position="relative">
                      <Input
                        accessibilityLabel={t("postJob.budgetLabel")}
                        placeholder={t("postJob.budgetPlaceholder", { defaultValue: "Enter budget (e.g. 25)" })}
                        style={{ paddingLeft: 38 }}
                        keyboardType="number-pad"
                        value={field.value ? String(field.value) : ""}
                        onChangeText={(v) => {
                          const nextBudget = Number(v.replace(/[^0-9]/g, "")) || 0;
                          field.onChange(nextBudget);
                          if (nextBudget > 0) clearErrors("budget");
                        }}
                        onFocus={() => scrollFieldIntoView("budget")}
                        onBlur={field.onBlur}
                        error={errors.budget ? t(errors.budget.message ?? "") : undefined}
                      />
                      <View pointerEvents="none" style={{ position: "absolute", left: 14, top: 15 }}><Text color="$colorMuted">€</Text></View>
                      </YStack>
                      </XStack>
                    )}
                  />
                </View>
              </YStack>
            ) : null}

            {step === 3 ? (
              <YStack gap="$5">
                <Text variant="h3">{t("postJob.optionsHeading")}</Text>
                <YStack gap="$2">
                  <Text variant="label">{t("postJob.recurrenceHeading")}</Text>
                  <XStack flexWrap="wrap" gap="$2">
                    {RECURRENCE_OPTIONS.map((option) => {
                      const isSelected = values.recurrence === option;
                      return (
                        <XStack
                          key={option}
                          borderRadius="$pill"
                          borderWidth={1.5}
                          borderColor={isSelected ? "$primary" : "$borderColor"}
                          backgroundColor={isSelected ? "$primary" : "$backgroundStrong"}
                          paddingHorizontal="$4"
                          paddingVertical="$2"
                          onPress={() => setValue("recurrence", option)}
                          accessibilityRole="button"
                          accessibilityLabel={t(`postJob.recurrence.${option}`)}
                          accessibilityState={{ selected: isSelected }}
                        >
                          <Text variant="small" fontWeight="600" color={isSelected ? "$primaryText" : "$color"}>
                            {t(`postJob.recurrence.${option}`)}
                          </Text>
                        </XStack>
                      );
                    })}
                  </XStack>
                </YStack>

                <YStack gap="$2">
                  <Text variant="label">{t("postJob.paymentHeading")}</Text>
                  <XStack flexWrap="wrap" gap="$2">
                    {PAYMENT_OPTIONS.map((option) => {
                      const isSelected = values.paymentPreference === option;
                      return (
                        <Controller
                          key={option}
                          control={control}
                          name="paymentPreference"
                          render={({ field }) => (
                            <XStack
                              borderRadius="$pill"
                              borderWidth={1.5}
                              borderColor={isSelected ? "$primary" : "$borderColor"}
                              backgroundColor={isSelected ? "$primary" : "$backgroundStrong"}
                              paddingHorizontal="$4"
                              paddingVertical="$2"
                              onPress={() => field.onChange(option)}
                              accessibilityRole="button"
                              accessibilityLabel={t(`postJob.payment.${option}`)}
                              accessibilityState={{ selected: isSelected }}
                            >
                              <Text variant="small" fontWeight="600" color={isSelected ? "$primaryText" : "$color"}>
                                {t(`postJob.payment.${option}`)}
                              </Text>
                            </XStack>
                          )}
                        />
                      );
                    })}
                  </XStack>
                </YStack>

              </YStack>
            ) : null}

            {step === 4 ? (
              <YStack gap="$4">
                <Text variant="h3">{t("postJob.reviewHeading")}</Text>

                {media.length > 0 ? <MediaCarousel media={media} /> : null}

                <Text variant="label" color="$brand600">
                  {selectedCategory?.name[locale] ?? selectedCategory?.name.en ?? ""}
                </Text>

                <Text variant="h2">{values.title}</Text>
                <Text variant="body" muted>
                  {values.description}
                </Text>

                <Card gap="$3">
                  <XStack flexWrap="wrap" gap="$4">
                    <IconValue icon="pricetag-outline" value={new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(values.budget)} />
                    <IconValue icon="calendar-outline" value={formatDisplayDate(values.date)} />
                    <IconValue
                      icon="time-outline"
                      value={new Date(values.date).toLocaleTimeString(locale, {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    />
                    <IconValue icon="person-outline" value={t("postJob.peopleCount", { count: values.peopleNeeded })} />
                  </XStack>
                  <XStack alignItems="flex-start" gap="$2">
                    <Ionicons name="location-outline" size={16} color="#4F8266" style={{ marginTop: 2 }} />
                    <Text variant="body" flex={1}>
                      {combineJobAddress(values.address, values.addressDetails)}
                    </Text>
                  </XStack>
                  <IconValue icon="card-outline" value={t("postJob.paymentReview", { method: t(`postJob.payment.${values.paymentPreference}`) })} muted />
                </Card>
              </YStack>
            ) : null}
            </YStack>
            </ScrollView>
          </KeyboardScrollContext.Provider>

          {!isKeyboardVisible ? (
            <YStack padding="$4" gap="$3" borderTopWidth={1} borderColor="$borderColor" backgroundColor="$background">
              {submitError ? (
                <YStack gap="$2">
                  <Text variant="small" color="$danger">
                    {submitError}
                  </Text>
                  {location.status === "denied" ? (
                    <Button variant="outline" onPress={() => void requestLocation()}>
                      {t("postJob.locationRetry")}
                    </Button>
                  ) : null}
                </YStack>
              ) : null}

              <XStack gap={12} alignItems="center" justifyContent="space-between">
                {step > 0 ? (
                  <Button variant="outline" onPress={goBack} borderRadius={12} borderColor="#4F8266" paddingHorizontal={24}>
                    {t("common.back")}
                  </Button>
                ) : null}
                {step < STEP_COUNT - 1 ? (
                  <Button onPress={goNext} flex={1} height={46} borderRadius={12} backgroundColor="#4F8266">
                    {t("common.continue")}
                  </Button>
                ) : (
                  <Button
                    onPress={onSubmit}
                    loading={
                      isRepostMode
                        ? repostJob.isPending
                        : isEditMode
                          ? updateJob.isPending
                          : createJob.isPending
                    }
                    disabled={
                      isRepostMode &&
                      !canSubmitRepost(hasSelectedDate, repostJob.isPending)
                    }
                    fullWidth
                  >
                    {isRepostMode
                      ? t("jobReposting.publish")
                      : isEditMode
                        ? t("jobEditing.saveChanges")
                        : t("postJob.publish")}
                  </Button>
                )}
              </XStack>
            </YStack>
          ) : null}
        </YStack>
      </KeyboardAvoidingView>
      <SavedAddressPickerSheet
        visible={savedAddressPickerOpen}
        savedAddresses={savedAddresses}
        initialCoords={location.status === "granted" ? location.coords : null}
        onClose={() => setSavedAddressPickerOpen(false)}
        onSelect={useSavedAddress}
      />
    </SafeAreaView>
  );
}

interface BrandDatePickerProps {
  visible: boolean;
  locale: SupportedLocale;
  selectedDate: Date;
  month: Date;
  minimumDate: Date;
  onMonthChange: (month: Date) => void;
  onSelectDate: (date: Date) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

function BrandDatePicker({
  visible,
  locale,
  selectedDate,
  month,
  minimumDate,
  onMonthChange,
  onSelectDate,
  onCancel,
  onConfirm,
}: BrandDatePickerProps) {
  const { t } = useTranslation();
  const minimumDay = startOfDay(minimumDate);
  const calendarWeeks = getCalendarWeeks(month);
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(new Date(2023, 0, index + 1))
  );
  const canGoPreviousMonth = startOfMonth(month).getTime() > startOfMonth(minimumDay).getTime();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.datePickerBackdrop} onPress={onCancel}>
        <Pressable style={styles.datePickerCard} onPress={(event) => event.stopPropagation()}>
          <YStack backgroundColor="$backgroundStrong" borderRadius="$md" overflow="hidden">
            <YStack backgroundColor="$primary" padding="$4" gap="$1">
              <Text variant="body" color="$primaryText" opacity={0.78} fontWeight="600">
                {selectedDate.getFullYear()}
              </Text>
              <Text variant="h1" color="$primaryText">
                {selectedDate.toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" })}
              </Text>
            </YStack>

            <YStack padding="$4" gap="$4">
              <XStack alignItems="center" justifyContent="space-between">
                <XStack
                  width={40}
                  height={40}
                  borderRadius={20}
                  alignItems="center"
                  justifyContent="center"
                  opacity={canGoPreviousMonth ? 1 : 0.3}
                  onPress={canGoPreviousMonth ? () => onMonthChange(addMonths(month, -1)) : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={t("datePicker.previousMonth")}
                >
                  <Ionicons name="chevron-back" size={24} color={DATE_PICKER_BRAND_COLOR} />
                </XStack>
                <Text variant="body" fontWeight="700">
                  {month.toLocaleDateString(locale, { month: "long", year: "numeric" })}
                </Text>
                <XStack
                  width={40}
                  height={40}
                  borderRadius={20}
                  alignItems="center"
                  justifyContent="center"
                  onPress={() => onMonthChange(addMonths(month, 1))}
                  accessibilityRole="button"
                  accessibilityLabel={t("datePicker.nextMonth")}
                >
                  <Ionicons name="chevron-forward" size={24} color={DATE_PICKER_BRAND_COLOR} />
                </XStack>
              </XStack>

              <XStack justifyContent="space-between">
                {weekdayLabels.map((day, index) => (
                  <YStack key={`${day}-${index}`} width={DATE_PICKER_DAY_SIZE} alignItems="center">
                    <Text variant="body" muted>
                      {day}
                    </Text>
                  </YStack>
                ))}
              </XStack>

              <YStack gap="$2">
                {calendarWeeks.map((week, weekIndex) => (
                  <XStack key={weekIndex} justifyContent="space-between">
                    {week.map((date, dayIndex) => {
                      if (!date) {
                        return (
                          <YStack
                            key={`empty-${dayIndex}`}
                            width={DATE_PICKER_DAY_SIZE}
                            height={DATE_PICKER_DAY_SIZE}
                          />
                        );
                      }

                      const isDisabled = startOfDay(date).getTime() < minimumDay.getTime();
                      const isSelected = isSameDay(date, selectedDate);

                      return (
                        <YStack
                          key={date.toISOString()}
                          width={DATE_PICKER_DAY_SIZE}
                          height={DATE_PICKER_DAY_SIZE}
                          borderRadius={DATE_PICKER_DAY_SIZE / 2}
                          alignItems="center"
                          justifyContent="center"
                          backgroundColor={isSelected ? "$primary" : "transparent"}
                          opacity={isDisabled ? 0.35 : 1}
                          onPress={isDisabled ? undefined : () => onSelectDate(date)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected, disabled: isDisabled }}
                          accessibilityLabel={date.toLocaleDateString(locale, {
                            weekday: "long",
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                          })}
                        >
                          <Text variant="body" color={isSelected ? "$primaryText" : "$color"}>
                            {date.getDate()}
                          </Text>
                        </YStack>
                      );
                    })}
                  </XStack>
                ))}
              </YStack>

              <XStack justifyContent="flex-end" gap="$2" paddingTop="$2">
                <Button variant="ghost" size="sm" onPress={onCancel}>
                  {t("datePicker.cancel")}
                </Button>
                <Button variant="ghost" size="sm" onPress={onConfirm}>
                  {t("datePicker.confirm")}
                </Button>
              </XStack>
            </YStack>
          </YStack>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface BrandTimePickerProps {
  visible: boolean;
  locale: SupportedLocale;
  selectedTime: Date;
  onSelectTime: (time: Date) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

function BrandTimePicker({
  visible,
  locale,
  selectedTime,
  onSelectTime,
  onCancel,
  onConfirm,
}: BrandTimePickerProps) {
  const { t } = useTranslation();
  const [clockMode, setClockMode] = useState<"hour" | "minute">("hour");
  const selectedHour = getDisplayHour(selectedTime);
  const selectedMinute = String(selectedTime.getMinutes()).padStart(2, "0");
  const selectedMeridiem = getMeridiem(selectedTime);
  const clockOptions = clockMode === "hour"
    ? HOUR_OPTIONS
    : MINUTE_OPTIONS;
  const selectedClockValue = clockMode === "hour" ? selectedHour : selectedMinute;
  const handAngle = getClockAngle(clockMode, selectedClockValue);

  useEffect(() => {
    if (visible) setClockMode("hour");
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.datePickerBackdrop} onPress={onCancel}>
        <Pressable style={styles.datePickerCard} onPress={(event) => event.stopPropagation()}>
          <YStack backgroundColor="$backgroundStrong" borderRadius="$md" overflow="hidden">
            <YStack backgroundColor="$primary" padding="$4" style={styles.timePickerHeader}>
              <XStack alignItems="center" justifyContent="space-between">
                <XStack alignItems="center">
                  <Pressable
                    onPress={() => setClockMode("hour")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: clockMode === "hour" }}
                    accessibilityLabel={t("datePicker.hour", { value: selectedHour })}
                  >
                    <Text color="$primaryText" style={styles.timePickerHeaderTime}>
                      {selectedHour}
                    </Text>
                  </Pressable>
                  <Text color="$primaryText" opacity={0.65} style={styles.timePickerHeaderTime}>
                    :
                  </Text>
                  <Pressable
                    onPress={() => setClockMode("minute")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: clockMode === "minute" }}
                    accessibilityLabel={t("datePicker.minute", { value: selectedMinute })}
                  >
                    <Text
                      color="$primaryText"
                      opacity={clockMode === "minute" ? 1 : 0.65}
                      style={styles.timePickerHeaderTime}
                    >
                      {selectedMinute}
                    </Text>
                  </Pressable>
                </XStack>

                <YStack gap="$2" alignItems="center">
                  {MERIDIEM_OPTIONS.map((meridiem) => {
                    const isSelected = selectedMeridiem === meridiem;
                    const localizedMeridiem = getLocalizedMeridiem(locale, meridiem);
                    return (
                      <Pressable
                        key={meridiem}
                        onPress={() => onSelectTime(setTimeMeridiem(selectedTime, meridiem))}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={localizedMeridiem}
                      >
                        <Text
                          variant="h3"
                          color="$primaryText"
                          opacity={isSelected ? 1 : 0.58}
                          fontWeight="700"
                        >
                          {localizedMeridiem}
                        </Text>
                      </Pressable>
                    );
                  })}
                </YStack>
              </XStack>
            </YStack>

            <YStack padding="$4" gap="$3" alignItems="center">
              <View style={styles.timePickerClockFace}>
                <View
                  style={[
                    styles.timePickerHand,
                    {
                      transform: [{ rotate: `${handAngle}deg` }],
                    },
                  ]}
                />
                <View style={styles.timePickerCenterDot} />

                {clockOptions.map((option) => {
                  const isSelected = selectedClockValue === option;
                  const position = getClockOptionPosition(clockMode, option);

                  return (
                    <Pressable
                      key={option}
                      style={[
                        styles.timePickerNumber,
                        position,
                        isSelected ? styles.timePickerNumberSelected : null,
                      ]}
                      onPress={() => {
                        if (clockMode === "hour") {
                          onSelectTime(
                            setTimeHour(selectedTime, option)
                          );
                          setClockMode("minute");
                        } else {
                          onSelectTime(setTimeMinute(selectedTime, option));
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={clockMode === "hour" ? t("datePicker.hour", { value: option }) : t("datePicker.minute", { value: option })}
                    >
                      <Text
                        variant="h4"
                        color={isSelected ? "$primaryText" : "$color"}
                        fontWeight={isSelected ? "700" : "500"}
                      >
                        {option}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <XStack justifyContent="flex-end" alignItems="center" width="100%" paddingTop="$2">
                <XStack gap="$2">
                  <Button variant="ghost" size="sm" onPress={onCancel}>
                    {t("datePicker.cancel")}
                  </Button>
                  <Button variant="ghost" size="sm" onPress={onConfirm}>
                    {t("datePicker.confirm")}
                  </Button>
                </XStack>
              </XStack>
            </YStack>
          </YStack>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function mergeDateWithTime(date: Date, time: Date) {
  const merged = new Date(date);
  merged.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return merged;
}

function getClockAngle(mode: "hour" | "minute", value: string) {
  const numericValue = Number(value);
  if (mode === "hour") return (numericValue % 12) * 30 - 90;
  return numericValue * 6 - 90;
}

function getClockOptionPosition(mode: "hour" | "minute", value: string) {
  const angle = (getClockAngle(mode, value) * Math.PI) / 180;
  const x = TIME_PICKER_CLOCK_CENTER + Math.cos(angle) * TIME_PICKER_CLOCK_RADIUS;
  const y = TIME_PICKER_CLOCK_CENTER + Math.sin(angle) * TIME_PICKER_CLOCK_RADIUS;

  return {
    left: x - TIME_PICKER_CLOCK_NUMBER_SIZE / 2,
    top: y - TIME_PICKER_CLOCK_NUMBER_SIZE / 2,
  };
}

function getDisplayHour(time: Date) {
  const hour = time.getHours() % 12;
  return String(hour === 0 ? 12 : hour);
}

function getMeridiem(time: Date): (typeof MERIDIEM_OPTIONS)[number] {
  return time.getHours() >= 12 ? "PM" : "AM";
}

function setTimeHour(time: Date, hourValue: string) {
  const updated = new Date(time);
  const hour = Number(hourValue) % 12;
  updated.setHours(getMeridiem(time) === "PM" ? hour + 12 : hour);
  return updated;
}

function getLocalizedMeridiem(
  locale: SupportedLocale,
  meridiem: (typeof MERIDIEM_OPTIONS)[number]
) {
  const hour = meridiem === "AM" ? 9 : 21;
  const parts = new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true }).formatToParts(
    new Date(2026, 0, 1, hour)
  );
  return parts.find((part) => part.type === "dayPeriod")?.value ?? meridiem;
}

function setTimeMinute(time: Date, minuteValue: string) {
  const updated = new Date(time);
  updated.setMinutes(Number(minuteValue));
  return updated;
}

function setTimeMeridiem(time: Date, meridiem: (typeof MERIDIEM_OPTIONS)[number]) {
  const updated = new Date(time);
  const hour = updated.getHours();
  if (meridiem === "AM" && hour >= 12) updated.setHours(hour - 12);
  if (meridiem === "PM" && hour < 12) updated.setHours(hour + 12);
  return updated;
}

function getCalendarWeeks(month: Date): (Date | null)[][] {
  const firstDay = startOfMonth(month);
  const daysInMonth = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: firstDay.getDay() }, () => null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(firstDay.getFullYear(), firstDay.getMonth(), day));
  }

  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (Date | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

function addMonths(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const styles = StyleSheet.create({
  datePickerBackdrop: {
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  datePickerCard: {
    borderRadius: 10,
    elevation: 12,
    maxWidth: 360,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    width: "100%",
  },
  timePickerHeader: {
    minHeight: 190,
    justifyContent: "center",
  },
  timePickerHeaderTime: {
    fontSize: 64,
    fontWeight: "400",
    lineHeight: 78,
  },
  timePickerClockFace: {
    backgroundColor: color.neutral100,
    borderRadius: TIME_PICKER_CLOCK_SIZE / 2,
    height: TIME_PICKER_CLOCK_SIZE,
    position: "relative",
    width: TIME_PICKER_CLOCK_SIZE,
  },
  timePickerHand: {
    backgroundColor: color.brand500,
    height: 2,
    left: TIME_PICKER_CLOCK_CENTER,
    position: "absolute",
    top: TIME_PICKER_CLOCK_CENTER - 1,
    transformOrigin: "left center",
    width: TIME_PICKER_HAND_LENGTH,
  },
  timePickerCenterDot: {
    backgroundColor: color.brand500,
    borderRadius: 5,
    height: 10,
    left: TIME_PICKER_CLOCK_CENTER - 5,
    position: "absolute",
    top: TIME_PICKER_CLOCK_CENTER - 5,
    width: 10,
  },
  timePickerNumber: {
    alignItems: "center",
    borderRadius: TIME_PICKER_CLOCK_NUMBER_SIZE / 2,
    height: TIME_PICKER_CLOCK_NUMBER_SIZE,
    justifyContent: "center",
    position: "absolute",
    width: TIME_PICKER_CLOCK_NUMBER_SIZE,
  },
  timePickerNumberSelected: {
    backgroundColor: color.brand500,
  },
});

import { Ionicons } from "@expo/vector-icons";
import * as ExpoLocation from "expo-location";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import Slider from "@react-native-community/slider";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, AppState, FlatList, Keyboard, Linking, Modal, Platform, Pressable, ScrollView, View, type ViewToken } from "react-native";
import { XStack, YStack } from "tamagui";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CustomerHeader } from "@/components/layout/CustomerHeader";
import { PillTabs } from "@/components/ui/PillTabs";
import { Screen } from "@/components/ui/Screen";
import { Text } from "@/components/ui/Text";
import { EmptyState } from "@/components/ui/states/EmptyState";
import { ErrorState } from "@/components/ui/states/ErrorState";
import { LoadingState } from "@/components/ui/states/LoadingState";
import { getApiErrorMessage } from "@/lib/apiClient";
import { useAuthStore } from "@/features/auth/store/authStore";
import { distanceKm, formatDistanceKm } from "@/lib/geo";
import { useCurrentLocation } from "@/lib/useCurrentLocation";
import type { HomeStackParamList } from "@/navigation/types";
import { JobCard } from "../components/JobCard";
import { JobFilterModal, type JobFilters } from "../components/JobFilterModal";
import { JobMapView } from "../components/JobMapView";
import { isGloballyVisibleJob, useCategories, useJobs } from "../hooks/useJobs";
import {
  getEffectiveSearchCategoryIds,
  getVisibleCategoriesForWorker,
  matchesWorkerCategories,
} from "../utils/workerCategoryFilter";
import { AdvertisementCard } from "@/features/advertisements/components/AdvertisementCard";
import { useAdvertisements } from "@/features/advertisements/hooks/useAdvertisements";
import { insertAdvertisements } from "@/features/advertisements/utils/insertAdvertisements";
import { searchPrecisePlace } from "@/features/orders/api/location.api";
import {
  AddressSearchError,
  resolveAddressSearch,
  type Coords,
} from "@/features/orders/components/LocationPickerMap";

type Props = NativeStackScreenProps<HomeStackParamList, "HomeList">;
type ViewMode = "map" | "list";

const MIN_RADIUS_KM = 5;
const MAX_RADIUS_KM = 50;
const DEFAULT_FILTERS: JobFilters = { categoryIds: [], minBudget: 0, maxBudget: 1000, peopleNeeded: null, emergencyOnly: false };

export function HomeScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const [searchInput, setSearchInput] = useState("");
  const [searchedLocation, setSearchedLocation] = useState<{ coords: Coords; address: string } | null>(null);
  const [searchErrorKey, setSearchErrorKey] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const searchRevision = useRef(0);
  const [viewMode, setViewMode] = useState<ViewMode>("map");
  const [chipCategory, setChipCategory] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState(18);
  const [radiusFitRevision, setRadiusFitRevision] = useState(0);
  const [queryRadiusKm, setQueryRadiusKm] = useState(18);
  const [hasLoadedJobs, setHasLoadedJobs] = useState(false);
  const [filters, setFilters] = useState<JobFilters>(DEFAULT_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [playingAdvertisementId, setPlayingAdvertisementId] = useState<string>();
  const [visibleAdvertisementIds, setVisibleAdvertisementIds] = useState<Set<string>>(() => new Set());
  const isFocused = useIsFocused();
  const currentUserId = useAuthStore((state) => state.user?.id);
  const workerCategories = useAuthStore((state) => state.user?.workerProfile?.categories);
  const { location, setLocation } = useCurrentLocation(false);
  const [showLocationCard, setShowLocationCard] = useState(true);
  const [findingLocation, setFindingLocation] = useState(false);
  const [deviceLocationOff, setDeviceLocationOff] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<{ coords: Coords; revision: number } | null>(null);
  const locationInFlight = useRef(false);
  const centerCoords = searchedLocation?.coords ?? (location.status === "granted" ? location.coords : null);

  const findLocation = useCallback(async (requestPermission: boolean) => {
    if (locationInFlight.current) return;
    locationInFlight.current = true;
    setFindingLocation(true);
    try {
      const servicesEnabled = await ExpoLocation.hasServicesEnabledAsync();
      setDeviceLocationOff(!servicesEnabled);
      if (!servicesEnabled) {
        setLocation({ status: "denied" });
        if (requestPermission) {
          if (Platform.OS === "android") await Linking.sendIntent("android.settings.LOCATION_SOURCE_SETTINGS");
          else await Linking.openSettings();
        }
        return;
      }
      let permission = await ExpoLocation.getForegroundPermissionsAsync();
      if (permission.status !== "granted" && requestPermission) {
        if (!permission.canAskAgain) {
          await Linking.openSettings();
          return;
        }
        permission = await ExpoLocation.requestForegroundPermissionsAsync();
      }
      if (permission.status !== "granted") {
        setLocation({ status: "denied" });
        return;
      }
      const last = await ExpoLocation.getLastKnownPositionAsync().catch(() => null);
      if (last) {
        const coords = { lat: last.coords.latitude, lng: last.coords.longitude };
        setLocation({ status: "granted", coords });
        setCameraTarget((previous) => ({ coords, revision: (previous?.revision ?? 0) + 1 }));
      }
      const current = await ExpoLocation.getCurrentPositionAsync({ mayShowUserSettingsDialog: false });
      const coords = { lat: current.coords.latitude, lng: current.coords.longitude };
      setLocation({ status: "granted", coords });
      setCameraTarget((previous) => ({ coords, revision: (previous?.revision ?? 0) + 1 }));
    } catch {
      setLocation((previous) => previous.status === "granted" ? previous : { status: "denied" });
      if (requestPermission) Alert.alert(t("home.locationCardTitle"), t("home.locationOff", { defaultValue: "Unable to find your location. Check your device location settings and try again." }));
    } finally {
      locationInFlight.current = false;
      setFindingLocation(false);
    }
  }, [setLocation, t]);

  useFocusEffect(useCallback(() => {
    void findLocation(false);
  }, [findLocation]));

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && isFocused) void findLocation(false);
    });
    return () => subscription.remove();
  }, [findLocation, isFocused]);

  const recenter = () => {
    setShowLocationCard(false);
    clearLocationSearch();
    void findLocation(true);
  };

  const categoriesQuery = useCategories();
  const visibleCategories = categoriesQuery.data
    ? getVisibleCategoriesForWorker(categoriesQuery.data, workerCategories)
    : undefined;
  const visibleCategoryIdSet = new Set((visibleCategories ?? []).map((category) => category._id));
  const effectiveFilterCategoryIds = visibleCategories
    ? filters.categoryIds.filter((id) => visibleCategoryIdSet.has(id))
    : filters.categoryIds;
  const effectiveFilters: JobFilters = {
    ...filters,
    categoryIds: effectiveFilterCategoryIds,
  };
  const queryCategoryIds = getEffectiveSearchCategoryIds(
    effectiveFilterCategoryIds,
    visibleCategories,
    workerCategories
  );
  const jobsQuery = useJobs({
    categoryId: queryCategoryIds && queryCategoryIds.length > 0 ? queryCategoryIds.join(",") : undefined,
    minBudget: effectiveFilters.minBudget > 0 ? effectiveFilters.minBudget : undefined,
    maxBudget: effectiveFilters.maxBudget < 1000 ? effectiveFilters.maxBudget : undefined,
    peopleNeeded: effectiveFilters.peopleNeeded ?? undefined,
    emergency: effectiveFilters.emergencyOnly ? true : undefined,
    lng: centerCoords?.lng,
    lat: centerCoords?.lat,
    radiusKm: centerCoords ? queryRadiusKm : undefined,
  });

  useEffect(() => {
    if (jobsQuery.isSuccess) setHasLoadedJobs(true);
  }, [jobsQuery.isSuccess]);

  const advertisementsQuery = useAdvertisements(viewMode === "list");

  useFocusEffect(
    useCallback(() => {
      void jobsQuery.refetch();
      if (viewMode === "list") void advertisementsQuery.refetch();
    }, [advertisementsQuery.refetch, jobsQuery.refetch, viewMode])
  );

  useEffect(() => {
    if (!isFocused || viewMode !== "list") {
      setPlayingAdvertisementId(undefined);
      setVisibleAdvertisementIds(new Set());
    }
  }, [isFocused, viewMode]);

  useEffect(
    () => () => {
      searchRevision.current += 1;
    },
    []
  );

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    setVisibleAdvertisementIds(new Set(viewableItems.flatMap((token) => {
      const item = token.item as ReturnType<typeof insertAdvertisements>[number];
      return item.kind === "advertisement" ? [item.advertisement._id] : [];
    })));
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;

  const allJobs = (jobsQuery.data?.items ?? []).filter(
    (job) =>
      isGloballyVisibleJob(job) &&
      job.clientId !== currentUserId &&
      matchesWorkerCategories(job, workerCategories)
  );
  const jobs = chipCategory ? allJobs.filter((job) => job.categoryId._id === chipCategory) : allJobs;
  const homeListItems = insertAdvertisements(jobs, advertisementsQuery.data ?? []);
  const activeFilterCount =
    effectiveFilters.categoryIds.length +
    (effectiveFilters.minBudget > 0 || effectiveFilters.maxBudget < 1000 ? 1 : 0) +
    (effectiveFilters.peopleNeeded ? 1 : 0) +
    (effectiveFilters.emergencyOnly ? 1 : 0);

  const getDistance = (jobCoords: [number, number]) => {
    if (!centerCoords) return undefined;
    return formatDistanceKm(distanceKm(centerCoords, { lng: jobCoords[0], lat: jobCoords[1] }));
  };

  const submitSearch = async () => {
    if (!searchInput.trim()) {
      setSearchErrorKey("locationPicker.emptySearch");
      return;
    }

    const revision = searchRevision.current + 1;
    searchRevision.current = revision;
    setSearchErrorKey(null);
    setIsSearching(true);
    try {
      const currentPermission = await ExpoLocation.getForegroundPermissionsAsync();
      const permission = currentPermission.status === "granted"
        ? currentPermission
        : await ExpoLocation.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        if (searchRevision.current === revision) setSearchErrorKey("locationPicker.permissionDenied");
        return;
      }

      const result = await resolveAddressSearch(
        searchInput,
        t("locationPicker.selected"),
        ExpoLocation.geocodeAsync,
        ExpoLocation.reverseGeocodeAsync,
        centerCoords ?? undefined,
        searchPrecisePlace,
        i18n.language
      );
      if (searchRevision.current !== revision) return;
      setSearchedLocation({ coords: result.coords, address: result.address });
      setCameraTarget((previous) => ({ coords: result.coords, revision: (previous?.revision ?? 0) + 1 }));
      setSearchInput(result.address);
      setSearchErrorKey(result.reverseGeocodeFailed ? "locationPicker.reverseFailed" : null);
      Keyboard.dismiss();
    } catch (error) {
      if (searchRevision.current !== revision) return;
      const code = error instanceof AddressSearchError ? error.code : "searchFailed";
      setSearchErrorKey(`locationPicker.${code}`);
    } finally {
      if (searchRevision.current === revision) setIsSearching(false);
    }
  };

  const clearLocationSearch = () => {
    searchRevision.current += 1;
    setSearchInput("");
    setSearchedLocation(null);
    setSearchErrorKey(null);
    setIsSearching(false);
  };

  return (
    <Screen padded={false} contentGap="$0" safeAreaEdges={["top", "left", "right"]}>
      <CustomerHeader title={t("navigation.home")} />
      <YStack padding="$4" gap="$3">
        <Modal visible={isFocused && showLocationCard && location.status === "denied"} transparent animationType="fade" onRequestClose={() => setShowLocationCard(false)}>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 24 }}>
          <Card padding="$4">
            <YStack gap="$3">
              <XStack alignItems="center" gap="$2">
                <Ionicons name="location-outline" size={22} color="#4F8266" />
                <Text variant="h4">{t("home.locationCardTitle")}</Text>
              </XStack>
              <Text muted>{deviceLocationOff ? t("home.locationServicesOff", { defaultValue: "Device location is turned off. Turn it on in your device settings to see nearby jobs." }) : t("home.locationCardBody")}</Text>
              <XStack gap="$2">
                <Button flex={1} variant="outline" onPress={() => setShowLocationCard(false)}>{t("home.locationNotNow")}</Button>
                <Button flex={1} onPress={recenter}>{t("home.locationEnable")}</Button>
              </XStack>
            </YStack>
          </Card>
          </View>
        </Modal>
        <XStack gap="$2" alignItems="center">
          <YStack flex={1}><Input
          placeholder={t("home.searchLocation", { defaultValue: "Search location" })}
          value={searchInput}
          onChangeText={(value) => { setSearchInput(value); setSearchErrorKey(null); }}
          returnKeyType="search"
          onSubmitEditing={() => void submitSearch()}
          rightElement={<Pressable onPress={() => void submitSearch()} accessibilityRole="button" accessibilityLabel={t("home.submitSearch")} style={{ padding: 10 }}>{isSearching ? <ActivityIndicator color="#4F8266" /> : <Ionicons name="search" size={20} color="#4F8266" />}</Pressable>}
          /></YStack>
          <XStack
            width={44}
            height={44}
            borderRadius={12}
            borderWidth={1.5}
            borderColor={activeFilterCount > 0 ? "$primary" : "$borderColor"}
            backgroundColor={activeFilterCount > 0 ? "$primary" : "$backgroundStrong"}
            alignItems="center"
            justifyContent="center"
            onPress={() => setIsFilterOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t("filters.open")}
          >
            <Ionicons name="options-outline" size={20} color={activeFilterCount > 0 ? "white" : "#4F8266"} />
          </XStack>
        </XStack>
        {searchErrorKey ? <Text variant="small" color="$danger">{t(searchErrorKey)}</Text> : null}
        <PillTabs options={[{ value: "map", label: t("home.map") }, { value: "list", label: t("home.list") }]} value={viewMode} onChange={setViewMode} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable onPress={() => setChipCategory(null)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: chipCategory === null ? "#E6EFE9" : "#E5E7EB", backgroundColor: chipCategory === null ? "#E6EFE9" : "white" }}><Text color={chipCategory === null ? "$primary" : "$color"}>{t("common.all", { defaultValue: "All" })}</Text></Pressable>
          {(visibleCategories ?? []).map((category) => {
            const count = allJobs.filter((job) => job.categoryId._id === category._id).length;
            const active = chipCategory === category._id;
            const locale = i18n.language.slice(0, 2) as keyof typeof category.name;
            return <Pressable key={category._id} onPress={() => setChipCategory(category._id)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: active ? "#E6EFE9" : "#E5E7EB", backgroundColor: active ? "#E6EFE9" : "white" }}><Text color={active ? "$primary" : "$color"}>{category.name[locale] ?? category.name.en} ({count})</Text></Pressable>;
          })}
        </ScrollView>
      </YStack>

      {jobsQuery.isLoading && !hasLoadedJobs && viewMode !== "map" ? (
        <LoadingState label={t("common.loading")} />
      ) : jobsQuery.isError ? (
        <ErrorState
          title={t("home.errorTitle")}
          message={getApiErrorMessage(jobsQuery.error, t("home.errorTitle"))}
          retryLabel={t("common.retry")}
          onRetry={() => jobsQuery.refetch()}
        />
      ) : viewMode === "map" ? (
        <JobMapView
          jobs={jobs}
          userCoords={centerCoords}
          searchedCoords={searchedLocation?.coords ?? null}
          radiusKm={radiusKm}
          radiusFitRevision={radiusFitRevision}
          cameraTarget={cameraTarget}
          findingLocation={findingLocation}
          onRecenter={recenter}
          onSearchArea={(coords) => { setSearchedLocation({ coords, address: "" }); setSearchInput(""); }}
          areaLabel={searchedLocation?.address || ""}
          radiusControl={<Slider minimumValue={MIN_RADIUS_KM} maximumValue={MAX_RADIUS_KM} step={1} value={radiusKm} onValueChange={setRadiusKm} onSlidingComplete={(value) => { setRadiusKm(value); setQueryRadiusKm(value); setRadiusFitRevision((revision) => revision + 1); }} minimumTrackTintColor="#4A7459" maximumTrackTintColor="#DDE3DA" thumbTintColor="#4A7459" accessibilityLabel={t("home.searchWithin")} />}
          onSelectJob={(job) => navigation.navigate("JobDetail", { jobId: job._id })}
        />
      ) : jobs.length === 0 ? (
        <EmptyState title={t("home.emptyTitle")} body={t("home.emptyBody")} />
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={homeListItems}
          keyExtractor={(item) => item.key}
          renderItem={({ item }) => (
            <YStack paddingHorizontal="$4" paddingBottom="$3">
              {item.kind === "job" ? (
                <JobCard
                  job={item.job}
                  distance={getDistance(item.job.location.coordinates)}
                  onPress={() => navigation.navigate("JobDetail", { jobId: item.job._id })}
                />
              ) : (
                <AdvertisementCard
                  advertisement={item.advertisement}
                  screenActive={isFocused && viewMode === "list" && visibleAdvertisementIds.has(item.advertisement._id)}
                  playbackAllowed={!playingAdvertisementId || playingAdvertisementId === item.advertisement._id}
                  onPlaybackChange={(playing) => setPlayingAdvertisementId(playing ? item.advertisement._id : undefined)}
                />
              )}
            </YStack>
          )}
          contentContainerStyle={{ paddingBottom: 8 }}
          refreshing={jobsQuery.isFetching || advertisementsQuery.isFetching}
          onRefresh={() => { void Promise.all([jobsQuery.refetch(), advertisementsQuery.refetch()]); }}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
        />
      )}

      {visibleCategories ? (
        <JobFilterModal
          visible={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          categories={visibleCategories}
          filters={effectiveFilters}
          onChange={setFilters}
          onClear={() => {
            setFilters(DEFAULT_FILTERS);
            setIsFilterOpen(false);
          }}
        />
      ) : null}
    </Screen>
  );
}

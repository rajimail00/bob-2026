import fs from "node:fs";
import path from "node:path";

const sourceRoot = path.join(__dirname, "..", "..", "..");

function read(relativePath) {
  return fs.readFileSync(path.join(sourceRoot, relativePath), "utf8");
}

test("Home filter sheet keeps Clear filters above the Android navigation bar", () => {
  const filter = read("features/home/components/JobFilterModal.tsx");

  expect(filter).toContain("navigationBarTranslucent");
  expect(filter).toContain('<SafeAreaView edges={["bottom"]}');
  expect(filter).toContain("style={{ flexShrink: 1 }}");
  expect(filter).toContain('onPress={onClear}');
});

test("customer and admin tabs render complete responsive translated labels", () => {
  const label = read("components/navigation/ResponsiveTabLabel.tsx");
  const customerTabs = read("navigation/MainTabNavigator.tsx");
  const adminTabs = read("navigation/AdminNavigator.tsx");

  expect(label).toContain("numberOfLines={2}");
  expect(label).toContain("adjustsFontSizeToFit");
  expect(label).toContain("minimumFontScale={0.65}");
  expect(customerTabs).toContain("<ResponsiveTabLabel");
  expect(adminTabs).toContain("<ResponsiveTabLabel");
});

test("header notification bells use a high-contrast white symbol", () => {
  const bell = read("features/notifications/components/NotificationBell.tsx");
  const customerHeader = read("components/layout/CustomerHeader.tsx");
  const adminHeader = read("features/admin/components/AdminHeader.tsx");

  expect(customerHeader).toContain("onBrand");
  expect(bell).toContain('color={onBrand ? "white" : "#4F8266"}');
  expect(adminHeader).toContain('name="notifications-outline" size={22} color="white"');
});

test("Home map and list fill the area above the tab bar without duplicate bottom spacing", () => {
  const home = read("features/home/screens/HomeScreen.tsx");

  expect(home).toContain('contentGap="$0"');
  expect(home).toContain('safeAreaEdges={["top", "left", "right"]}');
  expect(home).toContain('style={{ flex: 1 }}');
  expect(home).toContain('contentContainerStyle={{ paddingBottom: 8 }}');
});

test("Home keeps the map visible when there are no active jobs", () => {
  const home = read("features/home/screens/HomeScreen.tsx");
  const map = read("features/home/components/JobMapView.tsx");

  expect(home.indexOf('viewMode === "map"')).toBeLessThan(home.indexOf("jobs.length === 0"));
  expect(map).toContain("const DEFAULT_MAP_REGION: Region");
  expect(map).toContain("return DEFAULT_MAP_REGION");
  expect(map).not.toContain("?? 0");
});

test("Home resolves a place search at the Post Job zoom without coupling zoom to job radius", () => {
  const home = read("features/home/screens/HomeScreen.tsx");
  const map = read("features/home/components/JobMapView.tsx");

  expect(home).toContain("onSubmitEditing={() => void submitSearch()}");
  expect(home).toContain("resolveAddressSearch(");
  expect(home).toContain("searchPrecisePlace");
  expect(home).toContain("searchRevision.current !== revision");
  expect(home).toContain("setSearchedLocation({ coords: result.coords, address: result.address })");
  expect(home).toContain("setSearchedLocation(null)");
  expect(home).toContain("lng: centerCoords?.lng");
  expect(home).toContain("lat: centerCoords?.lat");
  expect(home).toContain("onValueChange={setRadiusKm}");
  expect(home).toContain("radiusKm: centerCoords ? queryRadiusKm : undefined");
  expect(home).toContain("radiusKm={radiusKm}");
  expect(home).toContain("searchedCoords={searchedLocation?.coords ?? null}");
  expect(map).toContain("mapRef.current?.animateToRegion(regionForLocation(userCoords), 350)");
  expect(map).toContain("const NEIGHBOURHOOD_LATITUDE_DELTA = 0.045");
  expect(map).toContain("const NEIGHBOURHOOD_LONGITUDE_DELTA = 0.045");
  expect(map).toContain("}, [userCoords]);");
  expect(map).not.toContain("regionForRadius");
  expect(map).toContain("ref={mapRef}");
  expect(map).toContain("searchedCoords ? (");
  expect(map).toContain("latitude: searchedCoords.lat, longitude: searchedCoords.lng");
  expect(map).not.toContain("<BlurView");
  expect(map).not.toContain('style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}');
});

test("Home map draws the live slider radius around current or searched coordinates", () => {
  const home = read("features/home/screens/HomeScreen.tsx");
  const map = read("features/home/components/JobMapView.tsx");

  expect(map).toContain("import MapView, { Circle, Marker, type Region }");
  expect(map).toContain("{userCoords ? (");
  expect(map).toContain("<Circle");
  expect(map).toContain("center={{ latitude: userCoords.lat, longitude: userCoords.lng }}");
  expect(map).toContain("radius={radiusKm * 1000}");
  expect(map).toContain('fillColor="rgba(79, 130, 102, 0.14)"');
  expect(home).toContain("onValueChange={setRadiusKm}");
  expect(home).toContain("setQueryRadiusKm(value)");
  expect(home).toContain("radiusKm: centerCoords ? queryRadiusKm : undefined");
  expect(home).toContain("const MIN_RADIUS_KM = 5");
  expect(home).toContain("const MAX_RADIUS_KM = 50");
  expect(home).toContain("minimumValue={MIN_RADIUS_KM}");
  expect(home).toContain("maximumValue={MAX_RADIUS_KM}");
  expect(home).toContain('t("home.searchWithin")');
  expect(home).toContain('t("home.searchRangeHint", { distance: `${radiusKm} km` })');
  expect(home).toContain("jobsQuery.isLoading && !hasLoadedJobs && viewMode !== \"map\"");
});

test("Home excludes the signed-in customer's own jobs from map and list", () => {
  const home = read("features/home/screens/HomeScreen.tsx");

  expect(home).toContain("useAuthStore((state) => state.user?.id)");
  expect(home).toContain("job.clientId !== currentUserId");
});

test("map jobs show full category information with compact uncropped marker artwork", () => {
  const card = read("features/home/components/JobCard.tsx");
  const map = read("features/home/components/JobMapView.tsx");
  const markerImages = read("features/home/constants/categoryMarkerImages.ts");

  expect(card).toContain("job.categoryId.name[locale] || job.categoryId.name.en");
  expect(map).toContain("const markerImage = getCategoryMarkerImage(job.categoryId.slug, isSelected)");
  expect(map).toContain("image={markerImage}");
  expect(map).toContain('anchor={{ x: 0.5, y: 0.92 }}');
  expect(markerImages).toContain("assets/map-markers/repair-default.png");
  expect(markerImages).toContain("assets/map-markers/repair-selected.png");
  expect(map).not.toContain("title={job.categoryId.name");
  expect(map).not.toContain("description={job.title}");
  expect(map).not.toContain("function CategoryPin");
  expect(map).not.toContain("pinColor=");
  expect(map).not.toContain("collapsable={false}");
});

test("job photos use a 16:9 cover preview with a full-image lightbox", () => {
  const carousel = read("features/home/components/MediaCarousel.tsx");

  expect(carousel).toContain("aspectRatio={16 / 9}");
  expect(carousel).toContain('resizeMode="cover"');
  expect(carousel).toContain('name="expand-outline"');
  expect(carousel).toContain("setLightboxUri(item.url)");
  expect(carousel).toContain('resizeMode="contain"');
  expect(carousel).toContain("statusBarTranslucent");
  expect(carousel).toContain("navigationBarTranslucent");
  expect(carousel).toContain('edges={["top", "right", "bottom", "left"]}');
  expect(carousel).toContain("onRequestClose={() => setLightboxUri(null)}");
  expect(carousel).toContain('from "expo-video"');
  expect(carousel).toContain("<CarouselVideo uri={item.url} />");
  expect(carousel).toContain("nativeControls");
});

test("job cards use a native video view for video attachment previews", () => {
  const card = read("features/home/components/JobCard.tsx");

  expect(card).toContain('from "expo-video"');
  expect(card).toContain("function JobCardVideoThumbnail");
  expect(card).toContain('<JobCardVideoThumbnail uri={thumbnail.url} />');
  expect(card).toContain('contentFit="cover"');
  expect(card).toContain("nativeControls={false}");
});

test("all native job marker images provide sharp consistent density variants", () => {
  const markerDirectory = path.join(sourceRoot, "..", "assets", "map-markers");
  const markerFiles = fs.readdirSync(markerDirectory).filter((name) => name.endsWith(".png"));

  expect(markerFiles.length).toBe(96);
  for (const name of markerFiles) {
    const png = fs.readFileSync(path.join(markerDirectory, name));
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    const expectedDimensions = name.includes("@3x")
      ? [156, 183]
      : name.includes("@2x")
        ? [104, 122]
        : [52, 61];
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(expectedDimensions);
  }
});

test("welcome screen uses the canonical BOB mark instead of a letter placeholder", () => {
  const welcome = read("features/auth/screens/WelcomeScreen.tsx");

  expect(welcome).toContain("<BobLogo size={96} />");
  expect(welcome).not.toContain("<Text variant=\"display\"");
});

test("My Orders keeps the applicant count clear of the card heading", () => {
  const card = read("features/home/components/JobCard.tsx");
  const postedJob = read("features/orders/components/PostedJobRow.tsx");

  expect(postedJob).toContain('placement: "footer-bottom-right"');
  expect(card).toContain('badge?.placement === "footer-bottom-right"');
  expect(card).toContain('alignSelf={floating ? undefined : "flex-end"}');
  expect(card).toContain('<XStack alignItems="flex-end" gap="$2">');
  expect(card).toContain('<Text variant="body" muted numberOfLines={2} flex={1}>');
});

test("customer tab screens do not add a second bottom safe-area gap", () => {
  const orders = read("features/orders/screens/OrdersScreen.tsx");
  const post = read("features/orders/screens/PostJobScreen.tsx");
  const profile = read("features/profile/screens/ProfileScreen.tsx");
  const settings = read("features/profile/screens/ProfileSettingsScreen.tsx");
  const categories = read("features/profile/screens/ProfileCategoriesScreen.tsx");
  const editProfile = read("features/profile/screens/EditProfileScreen.tsx");
  const notificationPreferences = read("features/profile/screens/ProfileNotificationPreferencesScreen.tsx");
  const customerTabEdges = 'safeAreaEdges={["top", "left", "right"]}';

  expect(orders).toContain(customerTabEdges);
  expect(post).toContain('edges={["top", "left", "right"]}');
  expect(post).not.toContain('edges={["top", "bottom"]}');
  expect(profile).toContain(customerTabEdges);
  expect(settings).toContain(customerTabEdges);
  expect(categories).toContain(customerTabEdges);
  expect(editProfile).toContain(customerTabEdges);
  expect(notificationPreferences).toContain(customerTabEdges);
});

test("job card titles have a clear hierarchy and room for longer names", () => {
  const card = read("features/home/components/JobCard.tsx");
  const orders = read("features/orders/screens/OrdersScreen.tsx");
  const postedJob = read("features/orders/components/PostedJobRow.tsx");

  expect(card).toContain('color={softTitle ? "$neutral700" : "$color"}');
  expect(card).toContain('numberOfLines={2}');
  expect(orders).toContain("softTitle");
  expect(postedJob).toContain("softTitle");
});

test("profile overview keeps its portrait close to the header", () => {
  const profile = read("features/profile/screens/ProfileScreen.tsx");

  expect(profile).toContain("paddingTop: 8");
  expect(profile).toContain('<YStack alignItems="center" gap="$1">');
  expect(profile).toContain('<XStack width="100%" height={44} justifyContent="flex-end" alignItems="center">');
  expect(profile.indexOf('name="settings-outline"')).toBeLessThan(profile.indexOf("<ProfilePortrait"));
  expect(profile).toContain('size={112}');
  expect(profile).not.toContain('position: "absolute", top: 0, right: 0');
});

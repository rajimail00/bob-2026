import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Image, Pressable, View } from "react-native";
import MapView, { Circle, Marker, PROVIDER_GOOGLE, type Region } from "react-native-maps";
import { XStack, YStack } from "tamagui";
import { Text } from "@/components/ui/Text";
import { getCategoryMarkerImage } from "../constants/categoryMarkerImages";
import { getClusterMarkerImage } from "../constants/clusterMarkerImages";
import type { Job } from "../types/job.types";
import { getCategoryIcon } from "../constants/categoryIcons";

interface JobMapViewProps {
  jobs: Job[];
  userCoords: { lat: number; lng: number } | null;
  searchedCoords: { lat: number; lng: number } | null;
  radiusKm: number;
  radiusFitRevision?: number;
  onSelectJob: (job: Job) => void;
  cameraTarget?: { coords: { lat: number; lng: number }; revision: number } | null;
  findingLocation?: boolean;
  onRecenter?: () => void;
  onSearchArea?: (coords: { lat: number; lng: number }) => void;
  areaLabel?: string;
  radiusControl?: ReactNode;
}

const DEFAULT_MAP_REGION: Region = {
  latitude: 51.1657,
  longitude: 10.4515,
  latitudeDelta: 10,
  longitudeDelta: 10,
};

const NEIGHBOURHOOD_LATITUDE_DELTA = 0.045;
const NEIGHBOURHOOD_LONGITUDE_DELTA = 0.045;

// Android ignores userInterfaceStyle, so explicitly keep Google Maps readable
// when the device is using a dark theme.
const LIGHT_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#f4f5f6" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#5f6368" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }] },
  { featureType: "landscape.natural", elementType: "geometry.fill", stylers: [{ color: "#eef2ee" }] },
  { featureType: "poi.park", elementType: "geometry.fill", stylers: [{ color: "#cdebd3" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#3d6b52" }] },
  { featureType: "poi.business", elementType: "labels", stylers: [{ visibility: "on" }] },
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: "#ffffff" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#dfe3e8" }] },
  { featureType: "road.arterial", elementType: "geometry.fill", stylers: [{ color: "#ffffff" }] },
  { featureType: "road.arterial", elementType: "geometry.stroke", stylers: [{ color: "#d2d8e0" }] },
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#a8c7fa" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#8ab4f8" }] },
  { featureType: "road.highway.controlled_access", elementType: "geometry.fill", stylers: [{ color: "#9bbff9" }] },
  { featureType: "water", elementType: "geometry.fill", stylers: [{ color: "#b3d8fd" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#4c78a8" }] },
];

function regionForLocation(coords: { lat: number; lng: number }): Region {
  return {
    latitude: coords.lat,
    longitude: coords.lng,
    latitudeDelta: NEIGHBOURHOOD_LATITUDE_DELTA,
    longitudeDelta: NEIGHBOURHOOD_LONGITUDE_DELTA,
  };
}

export function JobMapView({ jobs, userCoords, searchedCoords, radiusKm, radiusFitRevision = 0, onSelectJob, cameraTarget, findingLocation, onRecenter, onSearchArea, radiusControl }: JobMapViewProps) {
  const { t } = useTranslation();
  const mapRef = useRef<MapView>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [showSearchArea, setShowSearchArea] = useState(false);

  const initialRegion: Region = useMemo(() => {
    if (userCoords) {
      return regionForLocation(userCoords);
    }

    const firstJob = jobs[0];
    if (firstJob) {
      return {
        latitude: firstJob.location.coordinates[1],
        longitude: firstJob.location.coordinates[0],
        latitudeDelta: 0.08,
        longitudeDelta: 0.08,
      };
    }

    return DEFAULT_MAP_REGION;
  }, [userCoords, jobs]);

  useEffect(() => {
    if (!userCoords) return;
    mapRef.current?.animateToRegion(regionForLocation(userCoords), 350);
  }, [userCoords]);

  useEffect(() => {
    if (cameraTarget) mapRef.current?.animateToRegion(regionForLocation(cameraTarget.coords), 350);
  }, [cameraTarget]);

  const radiusFitValues = useRef({ userCoords, radiusKm });
  radiusFitValues.current = { userCoords, radiusKm };
  useEffect(() => {
    if (!radiusFitRevision) return;
    const { userCoords: center, radiusKm: distance } = radiusFitValues.current;
    if (!center) return;
    // Leave a small margin around the radius; mapPadding already reserves room
    // for the floating controls, so avoid applying that space a second time.
    const fitDistance = distance * 1.05;
    const latDelta = fitDistance / 111.32;
    const lngDelta = fitDistance / (111.32 * Math.max(Math.abs(Math.cos(center.lat * Math.PI / 180)), 0.01));
    mapRef.current?.fitToCoordinates([
      { latitude: Math.max(-85, center.lat - latDelta), longitude: center.lng },
      { latitude: Math.min(85, center.lat + latDelta), longitude: center.lng },
      { latitude: center.lat, longitude: Math.max(-180, center.lng - lngDelta) },
      { latitude: center.lat, longitude: Math.min(180, center.lng + lngDelta) },
    ], { edgePadding: { top: 12, bottom: 12, left: 12, right: 12 }, animated: true });
  }, [radiusFitRevision]);

  const selectedJob = jobs.find((j) => j._id === selectedJobId) ?? null;
  const groups = useMemo(() => {
    const list: { latitude: number; longitude: number; jobs: Job[] }[] = [];
    const latThreshold = (region?.latitudeDelta ?? initialRegion.latitudeDelta) * 0.16;
    const lngThreshold = (region?.longitudeDelta ?? initialRegion.longitudeDelta) * 0.16;
    for (const job of jobs) {
      const [longitude, latitude] = job.location.coordinates;
      const existing = list.find((group) => Math.abs(group.latitude - latitude) < latThreshold && Math.abs(group.longitude - longitude) < lngThreshold);
      if (existing) existing.jobs.push(job);
      else list.push({ latitude, longitude, jobs: [job] });
    }
    return list;
  }, [jobs, region, initialRegion]);

  return (
    <YStack flex={1} position="relative">
      <View style={{ flex: 1 }}>
        <MapView
          ref={mapRef}
          style={{ flex: 1 }}
          provider={PROVIDER_GOOGLE}
          userInterfaceStyle="light"
          customMapStyle={LIGHT_MAP_STYLE}
          mapPadding={{ top: 80, bottom: 150, left: 16, right: 16 }}
          initialRegion={initialRegion}
          onRegionChangeComplete={(next, details) => { setRegion(next); if (details?.isGesture) setShowSearchArea(true); }}
          onPress={() => setSelectedJobId(null)}
          toolbarEnabled={false}
        >
        {userCoords ? (
          <Circle
            center={{ latitude: userCoords.lat, longitude: userCoords.lng }}
            radius={radiusKm * 1000}
            fillColor="rgba(79, 130, 102, 0.14)"
            strokeColor="rgba(79, 130, 102, 0.78)"
            strokeWidth={2}
            zIndex={1}
          />
        ) : null}
        {searchedCoords ? (
          <Marker
            coordinate={{ latitude: searchedCoords.lat, longitude: searchedCoords.lng }}
            accessibilityLabel={t("locationPicker.selected")}
            zIndex={3}
          />
        ) : null}
        {groups.map((group) => {
          if (group.jobs.length > 1) return (
            <Marker
              key={`cluster-${group.jobs.map((item) => item._id).join("-")}`}
              coordinate={{ latitude: group.latitude, longitude: group.longitude }}
              anchor={{ x: 0.5, y: 0.5 }}
              image={getClusterMarkerImage(group.jobs.length)}
              zIndex={10}
              onPress={() => {
                const current = region ?? initialRegion;
                mapRef.current?.animateToRegion({ latitude: group.latitude, longitude: group.longitude, latitudeDelta: Math.max(current.latitudeDelta / 2, 0.002), longitudeDelta: Math.max(current.longitudeDelta / 2, 0.002) }, 350);
              }}
            />
          );
          const job = group.jobs[0];
          const isSelected = job._id === selectedJobId;
          const coordinate = {
            latitude: job.location.coordinates[1],
            longitude: job.location.coordinates[0],
          };

          const markerImage = getCategoryMarkerImage(job.categoryId.slug, isSelected);

          return (
            <Marker
              key={job._id}
              coordinate={coordinate}
              onPress={() => setSelectedJobId(job._id)}
              image={markerImage}
              anchor={{ x: 0.5, y: 0.92 }}
              zIndex={job.isEmergency ? 4 : 2}
            />
          );
        })}
        </MapView>
        <View pointerEvents="box-none" style={{ position: "absolute", top: 12, left: 16, right: 16, bottom: 12 }}>
          <View style={{ backgroundColor: "white", borderRadius: 14, paddingHorizontal: 14, paddingTop: 10, elevation: 3 }}><Text variant="small">{t("home.radiusShowing", { distance: radiusKm, count: jobs.length, defaultValue: `Radius: ${radiusKm} km  •  Showing ${jobs.length} jobs nearby` })}</Text>{radiusControl}</View>
          {showSearchArea && region && onSearchArea ? <Pressable onPress={() => { onSearchArea({ lat: region.latitude, lng: region.longitude }); setShowSearchArea(false); }} style={{ alignSelf: "flex-end", backgroundColor: "white", borderRadius: 20, padding: 10, marginTop: 8, elevation: 3 }}><Text variant="small">↻  Search this area</Text></Pressable> : null}
          {selectedJob ? <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "white", borderRadius: 16, elevation: 4, overflow: "hidden" }}>
            {selectedJob ? <Pressable onPress={() => onSelectJob(selectedJob)} style={{ flexDirection: "row", padding: 12, alignItems: "center", gap: 10 }}><Ionicons name={getCategoryIcon(selectedJob.categoryId.slug)} size={24} color="#4A7459" /><View style={{ flex: 1 }}><Text fontWeight="700" numberOfLines={1}>{selectedJob.title}</Text><Text variant="small" color="$primary">{new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR" }).format(selectedJob.budget)}{selectedJob.isEmergency ? " • Urgent" : ""} • {selectedJob.peopleNeeded} worker{selectedJob.peopleNeeded === 1 ? "" : "s"} needed</Text></View>{selectedJob.media?.find((media) => media.type === "photo") ? <Image source={{ uri: selectedJob.media.find((media) => media.type === "photo")?.url }} style={{ width: 56, height: 56, borderRadius: 10 }} /> : <Ionicons name={getCategoryIcon(selectedJob.categoryId.slug)} size={32} color="#4A7459" />}</Pressable> : null}
          </View> : null}
        </View>
        {findingLocation ? (
          <XStack position="absolute" top={12} alignSelf="center" backgroundColor="$backgroundStrong" borderRadius="$pill" paddingHorizontal="$3" paddingVertical="$2" alignItems="center" gap="$2">
            <ActivityIndicator size="small" color="#4F8266" />
            <Text variant="small">{t("home.findingLocation", { defaultValue: "Finding your location..." })}</Text>
          </XStack>
        ) : null}
        {onRecenter ? (
          <Pressable onPress={() => { setShowSearchArea(false); onRecenter(); }} accessibilityRole="button" accessibilityLabel={t("home.myLocation", { defaultValue: "My location" })} style={{ position: "absolute", right: 20, bottom: selectedJob ? 150 : 76, width: 48, height: 48, borderRadius: 24, backgroundColor: "white", alignItems: "center", justifyContent: "center", elevation: 4 }}>
            <Ionicons name="locate" size={24} color="#4F8266" />
          </Pressable>
        ) : null}
      </View>

    </YStack>
  );
}

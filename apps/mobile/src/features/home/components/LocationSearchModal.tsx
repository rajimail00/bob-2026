import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { searchPrecisePlace } from "@/features/orders/api/location.api";

type Place = { name: string; address: string; latitude: number; longitude: number };
type Props = { visible: boolean; language: string; coords: { lat: number; lng: number } | null; activeAddress: string; onClose: () => void; onCurrentLocation: () => void; onSelect: (place: Place) => void };

export function LocationSearchModal({ visible, language, coords, activeAddress, onClose, onCurrentLocation, onSelect }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [recents, setRecents] = useState<Place[]>([]);
  const [shortcuts, setShortcuts] = useState<Partial<Record<"Home" | "Work", Place>>>({});
  const [result, setResult] = useState<Place | null>(null);
  const [loading, setLoading] = useState(false);
  const revision = useRef(0);

  useEffect(() => {
    if (!visible) return;
    setQuery("");
  }, [visible]);

  useEffect(() => {
    const current = ++revision.current;
    setResult(null);
    setLoading(false);
    if (!visible || query.trim().length < 3) return;
    const timer = setTimeout(() => {
      setLoading(true);
      void searchPrecisePlace(query.trim(), coords ?? undefined, language).then((place) => {
        if (revision.current !== current) return;
        setResult(place ? { name: place.address.split(",")[0], address: place.address, latitude: place.coords.lat, longitude: place.coords.lng } : null);
      }).finally(() => { if (revision.current === current) setLoading(false); });
    }, 450);
    return () => { clearTimeout(timer); revision.current++; };
  }, [query, visible, language, coords?.lat, coords?.lng]);

  const choose = (place: Place, saveRecent = false) => {
    if (saveRecent) {
      const next = [place, ...recents.filter((item) => item.latitude !== place.latitude || item.longitude !== place.longitude)].slice(0, 10);
      setRecents(next);
    }
    onSelect(place);
    onClose();
  };
  const shortcut = (label: "Home" | "Work") => {
    const saved = shortcuts[label];
    if (saved) { choose(saved); return; }
    if (!coords || !activeAddress) { Alert.alert(`Set ${label}`, "First search for and select a location, then reopen search to save it here."); return; }
    const next = { ...shortcuts, [label]: { name: label, address: activeAddress, latitude: coords.lat, longitude: coords.lng } };
    setShortcuts(next);
  };

  return <Modal visible={visible} animationType="fade" onRequestClose={onClose}><SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
    <View style={{ margin: 14, paddingHorizontal: 14, height: 52, borderRadius: 24, backgroundColor: "#F3F4F6", flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Pressable onPress={onClose} accessibilityLabel="Close location search"><Ionicons name="arrow-back" size={24} color="#374151" /></Pressable>
      {visible ? <TextInput autoFocus value={query} onChangeText={setQuery} placeholder={t("home.searchLocation", { defaultValue: "Search location" })} style={{ flex: 1, fontSize: 17, color: "#111827" }} /> : null}
      {query ? <Pressable onPress={() => setQuery("")} accessibilityLabel="Clear search"><Ionicons name="close" size={24} color="#374151" /></Pressable> : null}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 20 }}>
      {(["Current location", "Home", "Work"] as const).map((label) => <Pressable key={label} onPress={() => label === "Current location" ? (onClose(), onCurrentLocation()) : shortcut(label)} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Ionicons name={label === "Current location" ? "locate" : label === "Home" ? "home-outline" : "briefcase-outline"} size={22} color="#4A7459" /><View><Text style={{ color: "#111827", fontSize: 15 }}>{label}</Text>{label !== "Current location" ? <Text style={{ color: "#6B7280", maxWidth: 130 }} numberOfLines={1}>{shortcuts[label]?.address ?? "Set location"}</Text> : null}</View></Pressable>)}
    </ScrollView>
    <View style={{ height: 8, backgroundColor: "#F3F4F6" }} />
    <View style={{ flexDirection: "row", justifyContent: "space-between", padding: 18 }}><Text style={{ fontSize: 17, fontWeight: "600" }}>{query.trim().length >= 3 ? "Search results" : "Recent (this session)"}</Text>{!query && recents.length ? <Text onPress={() => setRecents([])} style={{ color: "#4A7459" }}>Clear history</Text> : null}</View>
    {loading ? <ActivityIndicator color="#4A7459" /> : <ScrollView keyboardShouldPersistTaps="handled">{(query.trim().length >= 3 ? (result ? [result] : []) : recents).map((place, index) => <Pressable key={`${place.latitude}-${place.longitude}-${index}`} onPress={() => choose(place, query.trim().length >= 3)} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}><Ionicons name={query ? "location-outline" : "time-outline"} size={23} color="#6B7280" /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, color: "#111827" }}>{place.name}</Text><Text style={{ color: "#6B7280", marginTop: 3 }} numberOfLines={2}>{place.address}</Text></View></Pressable>)}</ScrollView>}
  </SafeAreaView></Modal>;
}

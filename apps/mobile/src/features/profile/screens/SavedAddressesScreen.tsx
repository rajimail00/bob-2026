import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Alert, Pressable } from "react-native";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Screen } from "@/components/ui/Screen";
import { Text } from "@/components/ui/Text";
import { LocationPickerMap, type Coords } from "@/features/orders/components/LocationPickerMap";
import { searchPrecisePlace } from "@/features/orders/api/location.api";
import { useDeleteSavedAddress, useSaveAddress } from "@/features/auth/hooks/useAuthMutations";
import { useAuthStore } from "@/features/auth/store/authStore";
import type { SavedAddress, SavedAddressSlot } from "@/features/auth/types/auth.types";
import { getApiErrorMessage } from "@/lib/apiClient";
import { useCurrentLocation } from "@/lib/useCurrentLocation";
import type { ProfileStackParamList } from "@/navigation/types";
import { ProfileBackButton } from "../components/ProfileBackButton";

type Props = NativeStackScreenProps<ProfileStackParamList, "SavedAddresses">;

const SLOTS: { slot: SavedAddressSlot; icon: keyof typeof Ionicons.glyphMap }[] = [
  { slot: "home", icon: "home-outline" },
  { slot: "work", icon: "briefcase-outline" },
  { slot: "other", icon: "location-outline" },
];

const FALLBACK_COORDS: Coords = { lat: 8.5241, lng: 76.9366 };

export function SavedAddressesScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const { location, requestLocation } = useCurrentLocation();
  const saveAddress = useSaveAddress();
  const deleteAddress = useDeleteSavedAddress();
  const [editingSlot, setEditingSlot] = useState<SavedAddressSlot | null>(null);
  const [address, setAddress] = useState("");
  const [addressDetails, setAddressDetails] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [error, setError] = useState<string>();

  const savedBySlot = useMemo(
    () => new Map((user?.savedAddresses ?? []).map((saved) => [saved.slot, saved])),
    [user?.savedAddresses]
  );

  const startEditing = (slot: SavedAddressSlot) => {
    const saved = savedBySlot.get(slot);
    setEditingSlot(slot);
    setAddress(saved?.address ?? "");
    setAddressDetails(saved?.addressDetails ?? "");
    setCoords(saved?.location ?? (location.status === "granted" ? location.coords : null));
    setError(undefined);
  };

  const save = async () => {
    if (!editingSlot || !address.trim() || !coords) {
      setError(t("savedAddresses.locationRequired"));
      return;
    }
    setError(undefined);
    try {
      await saveAddress.mutateAsync({
        slot: editingSlot,
        address: { address: address.trim(), addressDetails: addressDetails.trim(), location: coords },
      });
      setEditingSlot(null);
    } catch (saveError) {
      setError(getApiErrorMessage(saveError, t("savedAddresses.saveError")));
    }
  };

  const remove = (saved: SavedAddress) => {
    Alert.alert(t("savedAddresses.removeTitle"), t("savedAddresses.removeBody", { label: t(`savedAddresses.${saved.slot}`) }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.deleteAction"),
        style: "destructive",
        onPress: () => {
          void deleteAddress.mutateAsync(saved.slot).catch((deleteError) => {
            Alert.alert(t("savedAddresses.removeTitle"), getApiErrorMessage(deleteError, t("savedAddresses.removeError")));
          });
        },
      },
    ]);
  };

  const editorCoords = coords ?? (location.status === "granted" ? location.coords : FALLBACK_COORDS);

  return (
    <Screen scroll scrollBottomPadding={24} safeAreaEdges={["top", "left", "right"]}>
      <YStack gap="$4" paddingTop="$2">
        <XStack alignItems="center">
          <ProfileBackButton onPress={editingSlot ? () => setEditingSlot(null) : navigation.goBack} />
          <Text variant="h3" flex={1}>{editingSlot ? t("savedAddresses.editTitle") : t("savedAddresses.title")}</Text>
        </XStack>

        {editingSlot ? (
          <YStack gap="$4">
            <Text muted>{t("savedAddresses.editorHint", { label: t(`savedAddresses.${editingSlot}`) })}</Text>
            <LocationPickerMap
              coords={editorCoords}
              address={address}
              precisePlaceSearch={searchPrecisePlace}
              onLocationChange={(next) => {
                setCoords(next.coords);
                setAddress(next.address);
                setError(undefined);
              }}
            />
            <Input
              label={t("savedAddresses.detailsLabel")}
              placeholder={t("savedAddresses.detailsPlaceholder")}
              value={addressDetails}
              onChangeText={setAddressDetails}
              maxLength={200}
            />
            {location.status === "denied" && !coords ? (
              <Button variant="outline" onPress={() => void requestLocation()}>{t("postJob.locationRetry")}</Button>
            ) : null}
            {error ? <Text variant="small" color="$danger">{error}</Text> : null}
            <Button fullWidth loading={saveAddress.isPending} onPress={() => void save()}>{t("common.save")}</Button>
          </YStack>
        ) : (
          <YStack gap="$3">
            <Text muted>{t("savedAddresses.hint")}</Text>
            {SLOTS.map(({ slot, icon }) => {
              const saved = savedBySlot.get(slot);
              return (
                <YStack key={slot} borderWidth={1} borderColor="$borderColor" borderRadius="$lg" padding="$4" gap="$3" backgroundColor="$backgroundStrong">
                  <XStack alignItems="center" gap="$3">
                    <Ionicons name={icon} size={22} color="#4F8266" />
                    <Text variant="h4" flex={1}>{t(`savedAddresses.${slot}`)}</Text>
                    {saved ? <Text variant="caption" color="$primary">{t("savedAddresses.saved")}</Text> : null}
                  </XStack>
                  {saved ? (
                    <>
                      <Text>{saved.address}</Text>
                      {saved.addressDetails ? <Text muted variant="small">{saved.addressDetails}</Text> : null}
                      <XStack gap="$2">
                        <Button flex={1} variant="outline" onPress={() => startEditing(slot)}>{t("common.edit")}</Button>
                        <Button flex={1} variant="destructive" loading={deleteAddress.isPending} onPress={() => remove(saved)}>{t("common.deleteAction")}</Button>
                      </XStack>
                    </>
                  ) : (
                    <Button variant="outline" onPress={() => startEditing(slot)}>{t("savedAddresses.add")}</Button>
                  )}
                </YStack>
              );
            })}
          </YStack>
        )}
      </YStack>
    </Screen>
  );
}

import { Ionicons } from "@expo/vector-icons";
import { findNodeHandle, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, type TextInput } from "react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { KeyboardScrollContext } from "@/components/ui/KeyboardScrollContext";
import { Text } from "@/components/ui/Text";
import {
  useCreateSavedAddress,
  useDeleteSavedAddress,
  useSaveAddress,
} from "@/features/auth/hooks/useAuthMutations";
import type { SavedAddress } from "@/features/auth/types/auth.types";
import { getApiErrorMessage } from "@/lib/apiClient";
import { searchPrecisePlace } from "../api/location.api";
import { LocationPickerMap, type Coords } from "./LocationPickerMap";

const FIXED_SLOTS = ["home", "work", "other"] as const;
const SLOT_ICONS = { home: "home-outline", work: "briefcase-outline", other: "location-outline" } as const;
const FALLBACK_COORDS: Coords = { lat: 8.5241, lng: 76.9366 };

interface Props {
  visible: boolean;
  savedAddresses: SavedAddress[];
  initialCoords: Coords | null;
  onClose: () => void;
  onSelect: (address: SavedAddress) => void;
}

export function SavedAddressPickerSheet({ visible, savedAddresses, initialCoords, onClose, onSelect }: Props) {
  const scrollRef = useRef<ScrollView>(null);
  const focusTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollFocusedInput = useCallback((input: TextInput | null) => {
    if (!input) return;
    if (focusTimeout.current) clearTimeout(focusTimeout.current);
    focusTimeout.current = setTimeout(() => {
      const handle = findNodeHandle(input);
      if (handle !== null) scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(handle, 32, true);
    }, Platform.OS === "ios" ? 250 : 180);
  }, []);
  useEffect(() => () => { if (focusTimeout.current) clearTimeout(focusTimeout.current); }, []);
  const { t } = useTranslation();
  const saveAddress = useSaveAddress();
  const createAddress = useCreateSavedAddress();
  const deleteAddress = useDeleteSavedAddress();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [addressDetails, setAddressDetails] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [error, setError] = useState<string>();

  const savedByKey = useMemo(() => new Map(savedAddresses.map((item) => [item.slot, item])), [savedAddresses]);
  const isNewCustom = editingKey === "__new__";
  const isFixed = Boolean(editingKey && FIXED_SLOTS.includes(editingKey as (typeof FIXED_SLOTS)[number]));
  const isBusy = saveAddress.isPending || createAddress.isPending || deleteAddress.isPending;
  const editorCoords = coords ?? initialCoords ?? FALLBACK_COORDS;

  const resetEditor = () => {
    setEditingKey(null);
    setLabel("");
    setAddress("");
    setAddressDetails("");
    setCoords(null);
    setError(undefined);
  };

  const openEditor = (key: string) => {
    const saved = savedByKey.get(key);
    setEditingKey(key);
    setLabel(saved?.label ?? t(`savedAddresses.${key}`));
    setAddress(saved?.address ?? "");
    setAddressDetails(saved?.addressDetails ?? "");
    setCoords(saved?.location ?? initialCoords);
    setError(undefined);
  };

  const openNewCustom = () => {
    setEditingKey("__new__");
    setLabel("");
    setAddress("");
    setAddressDetails("");
    setCoords(initialCoords);
    setError(undefined);
  };

  const save = async () => {
    if (!editingKey || !address.trim() || !coords || (isNewCustom && !label.trim())) {
      setError(t("savedAddresses.locationRequired"));
      return;
    }
    setError(undefined);
    const input = { label: label.trim(), address: address.trim(), addressDetails: addressDetails.trim(), location: coords };
    try {
      if (isNewCustom) await createAddress.mutateAsync(input);
      else await saveAddress.mutateAsync({ slot: editingKey, address: input });
      resetEditor();
    } catch (saveError) {
      setError(getApiErrorMessage(saveError, t("savedAddresses.saveError")));
    }
  };

  const remove = async (saved: SavedAddress) => {
    try {
      await deleteAddress.mutateAsync(saved.slot);
      resetEditor();
    } catch (deleteError) {
      setError(getApiErrorMessage(deleteError, t("savedAddresses.removeError")));
    }
  };

  const choose = (saved: SavedAddress) => {
    onSelect(saved);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={editingKey ? resetEditor : onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.sheet}>
          <KeyboardScrollContext.Provider value={scrollFocusedInput}>
          <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
            <XStack alignItems="center" gap="$3">
              <Text variant="h3" flex={1}>{editingKey ? t("savedAddresses.editTitle") : t("savedAddresses.chooseTitle")}</Text>
              <Pressable onPress={editingKey ? resetEditor : onClose} accessibilityRole="button" accessibilityLabel={t("common.cancel")}>
                <Ionicons name="close-circle" size={30} color="#9AA793" />
              </Pressable>
            </XStack>

            {editingKey ? (
              <YStack gap="$3">
                {!isFixed ? (
                  <Input label={t("savedAddresses.nameLabel")} placeholder={t("savedAddresses.namePlaceholder")} value={label} onChangeText={setLabel} maxLength={60} />
                ) : (
                  <Text variant="label">{label}</Text>
                )}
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
                <Input label={t("savedAddresses.detailsLabel")} placeholder={t("savedAddresses.detailsPlaceholder")} value={addressDetails} onChangeText={setAddressDetails} maxLength={200} />
                {error ? <Text variant="small" color="$danger">{error}</Text> : null}
                <XStack gap="$2">
                  {!isNewCustom && savedByKey.get(editingKey) ? (
                    <Button flex={1} variant="destructive" loading={deleteAddress.isPending} onPress={() => void remove(savedByKey.get(editingKey)!)}>{t("common.deleteAction")}</Button>
                  ) : null}
                  <Button flex={1} loading={isBusy} onPress={() => void save()}>{t("common.save")}</Button>
                </XStack>
              </YStack>
            ) : (
              <YStack gap="$2">
                <Button variant="outline" onPress={openNewCustom}>{t("savedAddresses.addNew")}</Button>
                {FIXED_SLOTS.map((slot) => {
                  const saved = savedByKey.get(slot);
                  return (
                    <AddressRow
                      key={slot}
                      icon={SLOT_ICONS[slot]}
                      title={saved?.label ?? t(`savedAddresses.${slot}`)}
                      subtitle={saved?.address ?? t("savedAddresses.addSlot", { label: t(`savedAddresses.${slot}`) })}
                      onPress={saved ? () => choose(saved) : () => openEditor(slot)}
                      onEdit={() => openEditor(slot)}
                      canEdit={Boolean(saved)}
                    />
                  );
                })}
                {savedAddresses.filter((saved) => !FIXED_SLOTS.includes(saved.slot as (typeof FIXED_SLOTS)[number])).map((saved) => (
                  <AddressRow
                    key={saved.slot}
                    icon="navigate-outline"
                    title={saved.label}
                    subtitle={saved.address}
                    onPress={() => choose(saved)}
                    onEdit={() => openEditor(saved.slot)}
                    canEdit
                  />
                ))}
              </YStack>
            )}
          </ScrollView>
          </KeyboardScrollContext.Provider>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function AddressRow({ icon, title, subtitle, onPress, onEdit, canEdit }: { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle: string; onPress: () => void; onEdit: () => void; canEdit: boolean }) {
  return (
    <XStack borderBottomWidth={1} borderBottomColor="$borderColor" paddingVertical="$3" alignItems="center" gap="$3">
      <Pressable onPress={onPress} style={styles.addressPressable} accessibilityRole="button" accessibilityLabel={title}>
        <XStack alignItems="center" gap="$3" flex={1}>
          <YStack width={40} height={40} borderWidth={1} borderColor="$borderColor" borderRadius="$sm" alignItems="center" justifyContent="center">
            <Ionicons name={icon} size={21} color="#2563EB" />
          </YStack>
          <YStack flex={1} gap="$1"><Text fontWeight="700">{title}</Text><Text variant="small" muted numberOfLines={1}>{subtitle}</Text></YStack>
          <Ionicons name="chevron-forward" size={20} color="#6B7280" />
        </XStack>
      </Pressable>
      {canEdit ? <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`Edit ${title}`}><Ionicons name="pencil-outline" size={19} color="#4F8266" /></Pressable> : null}
    </XStack>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.38)" },
  sheet: { maxHeight: "88%", backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  content: { padding: 20, gap: 16, paddingBottom: 36 },
  addressPressable: { flex: 1 },
});

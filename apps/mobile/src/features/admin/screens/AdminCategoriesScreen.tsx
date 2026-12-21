import { useState } from "react";
import { Alert, Image, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { XStack, YStack } from "tamagui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Screen } from "@/components/ui/Screen";
import { Text } from "@/components/ui/Text";
import { ErrorState } from "@/components/ui/states/ErrorState";
import { LoadingState } from "@/components/ui/states/LoadingState";
import { adminApi } from "../api/admin.api";
import { AdminHeader } from "../components/AdminHeader";
import { CategoryImagePicker } from "../components/CategoryImagePicker";
import { getCategoryIcon } from "@/features/home/constants/categoryIcons";
import {
  adminKeys,
  useAdminCategories,
  useCreateAdminCategory,
  useDeleteAdminCategory,
  useUpdateAdminCategory,
} from "../hooks/useAdmin";
import type { Category, LocalizedText } from "../types/admin.types";

const emptyNames = (): LocalizedText => ({ en: "", de: "", es: "", fr: "" });
const localeCodes = ["en", "de", "es", "fr"] as const;
const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeCategorySlug(value: string) {
  return value
    .toLowerCase()
    .trimStart()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "");
}

export function AdminCategoriesScreen() {
  const { t, i18n } = useTranslation();
  const query = useAdminCategories();
  const create = useCreateAdminCategory();
  const update = useUpdateAdminCategory();
  const remove = useDeleteAdminCategory();
  const client = useQueryClient();
  const [editing, setEditing] = useState<Category>();
  const [editorOpen, setEditorOpen] = useState(false);
  const [slug, setSlug] = useState("");
  const [icon, setIcon] = useState("briefcase-outline");
  const [imageUrl, setImageUrl] = useState<string>();
  const [names, setNames] = useState<LocalizedText>(emptyNames());
  const [search, setSearch] = useState("");
  const currentLocale = i18n.language as keyof LocalizedText;

  const reset = () => {
    setEditorOpen(false);
    setEditing(undefined);
    setSlug("");
    setIcon("briefcase-outline");
    setImageUrl(undefined);
    setNames(emptyNames());
  };

  const choose = (category: Category) => {
    setEditorOpen(true);
    setEditing(category);
    setSlug(category.slug);
    setIcon(category.icon);
    setImageUrl(category.imageUrl ?? undefined);
    setNames(category.name);
  };

  const startCreate = () => {
    reset();
    setEditorOpen(true);
  };

  const normalizedSlug = normalizeCategorySlug(slug).replace(/-+$/, "");
  const valid = Boolean(CATEGORY_SLUG_PATTERN.test(normalizedSlug) && icon.trim() && Object.values(names).every((value) => value.trim()));
  const save = () => {
    const input = {
      slug: normalizedSlug,
      icon: icon.trim(),
      imageUrl: imageUrl ?? null,
      name: Object.fromEntries(
        localeCodes.map((locale) => [locale, names[locale].trim()])
      ) as LocalizedText,
      order: editing?.order ?? (query.data?.length ?? 0),
    };
    if (editing) update.mutate({ id: editing._id, ...input }, { onSuccess: reset });
    else create.mutate(input, { onSuccess: reset });
  };

  const move = async (category: Category, direction: -1 | 1) => {
    if (!query.data) return;
    const index = query.data.findIndex((item) => item._id === category._id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= query.data.length) return;
    const reordered = [...query.data];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    await adminApi.reorderCategories(reordered.map((item, order) => ({ id: item._id, order })));
    await client.invalidateQueries({ queryKey: adminKeys.categories });
  };

  const confirmDelete = (category: Category) => {
    Alert.alert(t("admin.categories.deleteTitle"), category.name[currentLocale] || category.name.en, [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("admin.categories.delete"),
        style: "destructive",
        onPress: () => remove.mutate(category._id, { onSuccess: editing?._id === category._id ? reset : undefined }),
      },
    ]);
  };

  const toggleHidden = (category: Category) => {
    update.mutate({ id: category._id, hidden: !category.hidden }, {
      onSuccess: () => setEditing((current) => current?._id === category._id ? { ...current, hidden: !category.hidden } : current),
    });
  };

  const filteredCategories = query.data?.filter((item) =>
    Object.values(item.name).some((name) => name.toLowerCase().includes(search.trim().toLowerCase()))
  );

  if (editorOpen) {
    return (
      <Screen scroll padded={false} scrollBottomPadding={24}>
        <AdminHeader title={editing ? "Edit Category" : "Add Category"} showBack hideAccount />
        <YStack padding="$4" gap="$4">
          <Text color="$primary" backgroundColor="$brand50" paddingHorizontal="$3" paddingVertical="$2" borderRadius={20} alignSelf="flex-start">Admin Panel • {editing ? `Category: ${editing.name.en}` : "New Category"}</Text>
          <Card elevated backgroundColor="$brand50" borderRadius={14} alignItems="center" gap="$3">
            <Ionicons name={getCategoryIcon(editing?.slug ?? slug)} size={54} color="#4F8266" />
            <Text variant="h4">{editing ? `${editing.name.en} Icon` : "Category Icon"}</Text>
            <CategoryImagePicker imageUrl={imageUrl} onChange={setImageUrl} />
          </Card>
          <Card elevated gap="$3" borderRadius={14}>
            <Text variant="h4">Category Name (4 Languages)</Text>
            {localeCodes.map((locale) => <Input key={locale} label={locale.toUpperCase()} value={names[locale]} onChangeText={(value) => setNames((current) => ({ ...current, [locale]: value }))} />)}
          </Card>
          {editing ? <Card elevated borderRadius={14} gap="$2"><XStack justifyContent="space-between" alignItems="center"><YStack flex={1}><Text variant="h4">App Visibility</Text><Text muted>Show this category to users on the job posting screen.</Text></YStack><Pressable onPress={() => toggleHidden(editing)}><Ionicons name={editing.hidden ? "eye-off-outline" : "eye-outline"} size={28} color="#4F8266" /></Pressable></XStack><Text color="$colorMuted">{editing.hidden ? "Hidden from users" : "Visible to users"}</Text></Card> : null}
          <Button fullWidth disabled={!valid} loading={create.isPending || update.isPending} onPress={save}>{editing ? "Save Changes" : "Create Category"}</Button>
          {editing ? <Button fullWidth variant="destructive" onPress={() => confirmDelete(editing)}>Delete Category</Button> : null}
        </YStack>
      </Screen>
    );
  }

  return (
    <Screen scroll padded={false} scrollBottomPadding={24}>
      <AdminHeader title="Categories" showBack hideAccount />
      <YStack padding="$4" gap="$4">
        <Text color="$primary" backgroundColor="$brand50" paddingHorizontal="$3" paddingVertical="$2" borderRadius={20} alignSelf="flex-start">Admin Panel • Category Management</Text>
        <Text variant="h2">Manage Categories</Text>
        <Text muted>Tap any category to edit, hide, or delete. Tap + to create new.</Text>

        <Card elevated gap="$4" display="none">
          <Text variant="h4">{editing ? t("admin.categories.edit") : t("admin.categories.add")}</Text>
          <CategoryImagePicker imageUrl={imageUrl} onChange={setImageUrl} />
          <Input
            label={t("admin.categories.shortName")}
            placeholder={t("admin.categories.shortNamePlaceholder")}
            value={slug}
            onChangeText={(value) => setSlug(normalizeCategorySlug(value))}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {localeCodes.map((locale) => (
            <Input
              key={locale}
              label={t("admin.categories.name", { language: locale.toUpperCase() })}
              value={names[locale]}
              onChangeText={(value) => setNames((current) => ({ ...current, [locale]: value }))}
            />
          ))}
          <Button fullWidth disabled={!valid} loading={create.isPending || update.isPending} onPress={save}>
            {editing ? t("admin.categories.saveChanges") : t("common.save")}
          </Button>
          {editing ? (
            <>
              <XStack justifyContent="center" gap="$3">
                <Pressable onPress={() => move(editing, -1)} role="button" aria-label={t("admin.categories.moveUp")} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#4F8266", alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="arrow-up" size={22} color="#4F8266" />
                </Pressable>
                <Pressable onPress={() => move(editing, 1)} role="button" aria-label={t("admin.categories.moveDown")} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#4F8266", alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="arrow-down" size={22} color="#4F8266" />
                </Pressable>
              </XStack>
              <XStack gap="$2">
                <Button flex={1} variant="outline" onPress={reset}>{t("common.cancel")}</Button>
                <Button flex={1} variant="destructive" onPress={() => confirmDelete(editing)}>{t("admin.categories.delete")}</Button>
              </XStack>
            </>
          ) : null}
        </Card>

        {query.isLoading ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState title={t("admin.common.loadError")} retryLabel={t("common.retry")} onRetry={() => query.refetch()} />
        ) : (
          <YStack gap="$3">
            <Text variant="h4">{t("admin.categories.existing")}</Text>
            <XStack flexWrap="wrap" gap="$3">
              {filteredCategories?.map((item) => (
                <Card key={item._id} elevated flexBasis="31%" width="31%" flexGrow={0} flexShrink={0} minHeight={124} padding="$3" gap="$2" opacity={item.hidden ? 0.48 : 1}>
                  <Pressable onPress={() => choose(item)} role="button" aria-label={t("admin.categories.editCategory", { name: item.name[currentLocale] || item.name.en })}>
                    <YStack alignItems="center" justifyContent="center" gap="$2">
                      {item.imageUrl ? (
                        <Image source={{ uri: item.imageUrl }} resizeMode="cover" style={{ width: 48, height: 48, borderRadius: 24 }} />
                      ) : (
                        <YStack width={52} height={52} borderRadius={26} backgroundColor="$brand100" alignItems="center" justifyContent="center">
                          <Ionicons name={getCategoryIcon(item.slug)} size={34} color="#4F8266" />
                        </YStack>
                      )}
                      <Text color="$primary" fontWeight="600" textAlign="center" numberOfLines={2}>
                        {item.name[currentLocale] || item.name.en}
                      </Text>
                    </YStack>
                  </Pressable>
                  {item.hidden ? <Text fontSize={10} color="$colorMuted" textAlign="center">Hidden</Text> : null}
                </Card>
              ))}
              <Pressable onPress={startCreate} style={{ width: "31.5%", minHeight: 150, borderWidth: 2, borderStyle: "dashed", borderColor: "#4F8266", borderRadius: 14, backgroundColor: "#F0F7F3", alignItems: "center", justifyContent: "center", gap: 8 }}><Ionicons name="add" size={34} color="#4F8266" /><Text color="$primary" fontWeight="600">Add Category</Text></Pressable>
            </XStack>
            <Text muted>Tip: Hidden categories are marked with a muted badge.</Text>
          </YStack>
        )}
      </YStack>
    </Screen>
  );
}

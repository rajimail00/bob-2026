import {
  getEffectiveSearchCategoryIds,
  getVisibleCategoriesForWorker,
  matchesWorkerCategories,
} from "../utils/workerCategoryFilter";

const categories = [
  { _id: "cat-1", slug: "cleaning", icon: "sparkles", order: 0, name: { en: "Cleaning", de: "Reinigung", es: "Limpieza", fr: "Menage" } },
  { _id: "cat-2", slug: "plumbing", icon: "wrench", order: 1, name: { en: "Plumbing", de: "Sanitaer", es: "Fontaneria", fr: "Plomberie" } },
  { _id: "cat-3", slug: "moving", icon: "cube", order: 2, name: { en: "Moving", de: "Umzug", es: "Mudanzas", fr: "Demenagement" } },
];

test("shows all categories when user has no worker profile categories", () => {
  expect(getVisibleCategoriesForWorker(categories, undefined)).toEqual(categories);
  expect(getVisibleCategoriesForWorker(categories, [])).toEqual(categories);
  expect(getEffectiveSearchCategoryIds([], categories, undefined)).toBeUndefined();
  expect(getEffectiveSearchCategoryIds(["cat-2"], categories, [])).toEqual(["cat-2"]);
});

test("restricts visible filter categories and default search IDs to worker profile categories", () => {
  const visible = getVisibleCategoriesForWorker(categories, ["cat-1", "moving"]);
  expect(visible.map((c) => c._id)).toEqual(["cat-1", "cat-3"]);

  expect(getEffectiveSearchCategoryIds([], visible, ["cat-1", "moving"])).toEqual(["cat-1", "cat-3"]);
  expect(getEffectiveSearchCategoryIds(["cat-3"], visible, ["cat-1", "moving"])).toEqual(["cat-3"]);
  expect(getEffectiveSearchCategoryIds(["cat-2"], visible, ["cat-1", "moving"])).toEqual(["cat-1", "cat-3"]);
});

test("matchesWorkerCategories hides stale jobs outside the worker's selected categories", () => {
  const cleaningJob = { categoryId: categories[0] };
  const plumbingJob = { categoryId: categories[1] };

  expect(matchesWorkerCategories(cleaningJob, ["cat-1"])).toBe(true);
  expect(matchesWorkerCategories(plumbingJob, ["cat-1"])).toBe(false);
  expect(matchesWorkerCategories(plumbingJob, ["plumbing"])).toBe(true);
  expect(matchesWorkerCategories(plumbingJob, undefined)).toBe(true);
});

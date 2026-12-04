import type { Category, Job } from "../types/job.types";

/**
 * Returns only categories configured on the user's worker profile (matching either ObjectId
 * or legacy slug), or all categories when no worker profile categories are set.
 */
export function getVisibleCategoriesForWorker(
  allCategories: Category[],
  workerCategories?: string[]
): Category[] {
  if (!workerCategories || workerCategories.length === 0) return allCategories;

  const allowed = new Set(workerCategories);
  return allCategories.filter((category) => allowed.has(category._id) || allowed.has(category.slug));
}

/**
 * Resolves the effective category IDs sent to GET /jobs so a worker with selected categories
 * only searches within those categories even before opening the filter sheet.
 */
export function getEffectiveSearchCategoryIds(
  selectedFilterIds: string[],
  visibleCategories: Category[] | undefined,
  workerCategories?: string[]
): string[] | undefined {
  if (workerCategories && workerCategories.length > 0) {
    if (!visibleCategories) return workerCategories;
    const allowedIds = visibleCategories.map((category) => category._id);
    if (selectedFilterIds.length === 0) return allowedIds;
    const narrowed = selectedFilterIds.filter((id) => allowedIds.includes(id));
    return narrowed.length > 0 ? narrowed : allowedIds;
  }

  return selectedFilterIds.length > 0 ? selectedFilterIds : undefined;
}

/** Client-side stale-cache guard matching the backend worker category restriction. */
export function matchesWorkerCategories(job: Job, workerCategories?: string[]): boolean {
  if (!workerCategories || workerCategories.length === 0) return true;
  const allowed = new Set(workerCategories);
  return allowed.has(job.categoryId._id) || allowed.has(job.categoryId.slug);
}

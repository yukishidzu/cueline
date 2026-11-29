import type { StorageAdapter, TourProgress } from './types';

const prefix = 'cueline:';

export const createLocalStorageAdapter = (): StorageAdapter => ({
  get(tourId) {
    if (typeof localStorage === 'undefined') return null;
    try {
      const value = localStorage.getItem(`${prefix}${tourId}`);
      if (!value) return null;
      const parsed = JSON.parse(value) as Partial<TourProgress>;
      return {
        completedVersion: Number(parsed.completedVersion) || 0,
        seenStepIds: Array.isArray(parsed.seenStepIds) ? parsed.seenStepIds.filter((id): id is string => typeof id === 'string') : [],
        ...(typeof parsed.dismissedAt === 'number' ? { dismissedAt: parsed.dismissedAt } : {}),
      };
    } catch {
      return null;
    }
  },
  set(tourId, progress) {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(`${prefix}${tourId}`, JSON.stringify(progress));
    } catch {
      return;
    }
  },
  remove(tourId) {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem(`${prefix}${tourId}`);
    } catch {
      return;
    }
  },
});

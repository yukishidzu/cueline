import type { StorageAdapter, TourProgress } from './types';

export const createLocalStorageAdapter = (prefix = 'cueline:'): StorageAdapter => {
  const memory = new Map<string, TourProgress>();
  const getStorage = (): Storage | null => {
    try {
      const storage = typeof window !== 'undefined' ? window.localStorage : undefined;
      if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
        return storage;
      }
    } catch {
      return null;
    }
    return null;
  };

  return {
    get(tourId) {
      const key = `${prefix}${tourId}`;
      const storage = getStorage();
      if (!storage) return memory.get(key) ?? null;
      try {
        const value = storage.getItem(key);
        if (!value) return memory.get(key) ?? null;
        const parsed = JSON.parse(value) as Partial<TourProgress>;
        return {
          completedVersion: Number(parsed.completedVersion) || 0,
          seenStepIds: Array.isArray(parsed.seenStepIds) ? parsed.seenStepIds.filter((id): id is string => typeof id === 'string') : [],
          ...(typeof parsed.dismissedAt === 'number' ? { dismissedAt: parsed.dismissedAt } : {}),
        };
      } catch {
        return memory.get(key) ?? null;
      }
    },
    set(tourId, progress) {
      const key = `${prefix}${tourId}`;
      memory.set(key, { ...progress, seenStepIds: [...progress.seenStepIds] });
      const storage = getStorage();
      if (!storage) return;
      try {
        storage.setItem(key, JSON.stringify(progress));
      } catch {
        return;
      }
    },
    remove(tourId) {
      const key = `${prefix}${tourId}`;
      memory.delete(key);
      const storage = getStorage();
      if (!storage) return;
      try {
        storage.removeItem(key);
      } catch {
        return;
      }
    },
  };
};

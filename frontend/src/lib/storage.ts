/* What the browser keeps. When it refuses (private window, full), it is remembered until the page closes. */
const memory = new Map<string, unknown>();

export const storage = {
  get<T>(key: string): T | null {
    if (memory.has(key)) return memory.get(key) as T;
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown) {
    memory.delete(key);
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      if (value == null) return;
      memory.set(key, value);
      try {
        localStorage.removeItem(key); // an old value must not come back later
      } catch {
        /* nothing is kept at all */
      }
    }
  },
};

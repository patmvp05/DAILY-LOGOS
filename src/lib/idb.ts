import { del, get, set } from 'idb-keyval';

// IndexedDB is best effort (private browsing, quota, tests): a failure only means no saved copy.
async function safely<T>(op: () => Promise<T>): Promise<T | undefined> {
  try {
    return await op();
  } catch {
    return undefined;
  }
}

export const idbGet = <T>(key: string) => safely(() => get<T>(key));
export const idbSet = (key: string, value: unknown) => safely(() => set(key, value));
export const idbDel = (key: string) => safely(() => del(key));

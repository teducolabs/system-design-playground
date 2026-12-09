/**
 * Browser-only persistence. There is no sign-in: each browser gets a random guest id (kept in localStorage),
 * and that guest's diagrams and versions are stored under keys namespaced by the id.
 *
 *   syslab.guestId                  → guest id
 *   syslab.<guestId>.diagrams       → DiagramDto[]
 *   syslab.<guestId>.scenarios      → ScenarioDto[]
 */

const GUEST_ID_KEY = 'syslab.guestId';

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

let cachedGuestId: string | null = null;

/** The guest id of this browser, created on first use */
export function getGuestId(): string {
  if (cachedGuestId) return cachedGuestId;
  let id: string | null = null;
  try {
    id = localStorage.getItem(GUEST_ID_KEY);
    if (!id) {
      id = `guest-${newId()}`;
      localStorage.setItem(GUEST_ID_KEY, id);
    }
  } catch {
    // localStorage blocked: use an in-memory id for this session
    id = id ?? `guest-${newId()}`;
  }
  cachedGuestId = id;
  return id;
}

const collectionKey = (name: string) => `syslab.${getGuestId()}.${name}`;

/** Read a JSON array collection for the current guest */
export function readCollection<T>(name: string): T[] {
  try {
    const raw = localStorage.getItem(collectionKey(name));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/** Write a JSON array collection for the current guest; throws a readable error when storage is full */
export function writeCollection<T>(name: string, items: T[]): void {
  try {
    localStorage.setItem(collectionKey(name), JSON.stringify(items));
  } catch {
    throw new Error('Browser storage is full or blocked. Delete some projects or export them as JSON.');
  }
}

export { newId };

/**
 * Anonymous guest identity, storage consent and small per-browser state. There are no accounts, no cookies and
 * nothing personal is stored.
 *
 *   syslab.consent                  → the visitor's storage choice (strictly necessary: remembers the answer)
 *   syslab.guestId                  → "guest-<random uuid>": owns this browser's projects on the server
 *                                     (sent as the X-Guest-Id header)
 *   syslab.<guestId>.draft          → Diagram JSON of the unsaved local draft (never sent to the server)
 *   syslab.<guestId>.lastOpened     → id of the project last open in the editor, or "draft"
 *
 * Only syslab.consent is written before the visitor accepts. Until then (or after "This session only") the guest
 * id, draft and last-opened project live in memory and are gone when the tab closes.
 *
 * Entering the playground calls ensureGuest(): an existing id reopens that guest's work, a missing one starts a
 * new guest. The id works like a password for this browser's projects: it is not shown in URLs and is only sent
 * to the SysLab API.
 */

const CONSENT_KEY = 'syslab.consent';
const CONSENT_VERSION = 1;
const GUEST_ID_KEY = 'syslab.guestId';
const GUEST_KEY_PREFIX = 'syslab.guest-';
const GUEST_ID_PATTERN = /^guest-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Keys left by older versions: the sign-in JWT and email (personal data) and the old shared draft */
const LEGACY_KEYS = ['auth_token', 'auth_user', 'sdp.scratch.v2'];

/** Remove data left by older versions of the app. Call once at startup. */
export function cleanupLegacyStorage(): void {
  try {
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // storage blocked: nothing to clean
  }
}

// ---------- Consent ----------

export type ConsentChoice = 'accepted' | 'session';

interface StoredConsent {
  v: number;
  choice: ConsentChoice;
  /** ISO date of the choice */
  at: string;
}

const listeners = new Set<() => void>();

function readConsent(): ConsentChoice | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredConsent;
    return parsed?.v === CONSENT_VERSION && (parsed.choice === 'accepted' || parsed.choice === 'session') ? parsed.choice : null;
  } catch {
    return null;
  }
}

let consent: ConsentChoice | null = readConsent();

/** The visitor's storage choice, or null if they have not answered yet */
export const getConsent = (): ConsentChoice | null => consent;

/** Whether the guest id and editor state may be kept in localStorage */
const canPersist = () => consent === 'accepted';

/** Subscribe to consent changes (for useSyncExternalStore) */
export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Record the visitor's choice. Accepting saves the anonymous id (the one in use this session, or a new one) and
 * the in-memory editor state. "This session only" deletes everything SysLab kept in this browser except the answer.
 */
export function setConsent(choice: ConsentChoice): void {
  consent = choice;
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, choice, at: new Date().toISOString() } satisfies StoredConsent));
  } catch {
    // storage blocked: the choice holds for this page session
  }
  if (choice === 'accepted') {
    const id = getGuestId();
    trySet(GUEST_ID_KEY, id);
    memory.forEach((value, key) => trySet(key, value));
  } else {
    removeStoredGuestData();
  }
  listeners.forEach((listener) => listener());
}

/** Forget the answer and every SysLab key (the banner shows again) */
export function withdrawConsent(): void {
  removeStoredGuestData();
  try {
    localStorage.removeItem(CONSENT_KEY);
  } catch {
    // ignore
  }
  consent = null;
  cachedGuestId = null;
  memory.clear();
  listeners.forEach((listener) => listener());
}

function removeStoredGuestData(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key === GUEST_ID_KEY || key.startsWith(GUEST_KEY_PREFIX))) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // ignore
  }
}

// ---------- Storage that respects consent (memory fallback) ----------

/** Values kept in memory while the visitor has not accepted storage */
const memory = new Map<string, string>();

function trySet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // full or blocked: the value stays in memory only
  }
}

function readValue(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  if (!canPersist()) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeValue(key: string, value: string): void {
  memory.set(key, value);
  if (canPersist()) trySet(key, value);
}

function removeValue(key: string): void {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

// ---------- Guest id ----------

/** Random v4 UUID; uses crypto.getRandomValues where randomUUID is unavailable (non-secure contexts) */
function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

let cachedGuestId: string | null = null;

const isValidGuestId = (value: string | null): value is string => !!value && GUEST_ID_PATTERN.test(value);

/** The guest id in use (stored, or in memory for this session), without creating one */
export function peekGuestId(): string | null {
  if (cachedGuestId) return cachedGuestId;
  if (!canPersist()) return null;
  try {
    const stored = localStorage.getItem(GUEST_ID_KEY);
    return isValidGuestId(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Make sure there is a guest id; isNew is true when one had to be created (a new visitor) */
export function ensureGuest(): { id: string; isNew: boolean } {
  const isNew = peekGuestId() === null;
  return { id: getGuestId(), isNew };
}

/**
 * The guest id, created on first use. Saved in localStorage only with consent; otherwise it lasts for this tab.
 * A malformed stored value is replaced.
 */
export function getGuestId(): string {
  if (cachedGuestId) return cachedGuestId;
  let id = peekGuestId();
  if (!id) {
    id = `guest-${randomUuid()}`;
    if (canPersist()) trySet(GUEST_ID_KEY, id);
  }
  cachedGuestId = id;
  return id;
}

// ---------- Editor state per guest ----------

const guestKey = (name: string) => `syslab.${getGuestId()}.${name}`;

export const LAST_OPENED_DRAFT = 'draft';

/** Project id last open in the editor, or LAST_OPENED_DRAFT, or null if the guest never opened anything */
export const getLastOpened = (): string | null => readValue(guestKey('lastOpened'));

export const setLastOpened = (value: string): void => writeValue(guestKey('lastOpened'), value);

/** The unsaved local draft (Diagram JSON), or null */
export const readDraft = (): string | null => readValue(guestKey('draft'));

export const writeDraft = (json: string): void => writeValue(guestKey('draft'), json);

export const clearDraft = (): void => removeValue(guestKey('draft'));

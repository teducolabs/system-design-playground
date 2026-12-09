import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Minimal in-memory localStorage for the node test environment */
class MemoryStorage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, String(v));
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  clear() {
    this.data.clear();
  }
  keys() {
    return [...this.data.keys()];
  }
}

let storage: MemoryStorage;
const load = () => import('./localStore');

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  vi.resetModules();
});

describe('localStore consent', () => {
  it('stores nothing before the visitor answers', async () => {
    const store = await load();
    const id = store.ensureGuest().id;
    store.writeDraft('{"d":1}');
    store.setLastOpened('abc');

    expect(id).toMatch(/^guest-[0-9a-f-]{36}$/);
    expect(store.readDraft()).toBe('{"d":1}');
    expect(storage.keys()).toEqual([]);
  });

  it('accepting keeps the id already in use and the in-memory state', async () => {
    const store = await load();
    const id = store.getGuestId();
    store.writeDraft('{"d":1}');

    store.setConsent('accepted');

    expect(storage.getItem('syslab.guestId')).toBe(id);
    expect(storage.getItem(`syslab.${id}.draft`)).toBe('{"d":1}');

    vi.resetModules();
    const reloaded = await load();
    expect(reloaded.getConsent()).toBe('accepted');
    expect(reloaded.ensureGuest()).toEqual({ id, isNew: false });
  });

  it('"this session only" and withdrawing remove the id from the browser', async () => {
    const store = await load();
    store.setConsent('accepted');
    const id = store.getGuestId();
    store.writeDraft('{}');

    store.setConsent('session');
    expect(storage.keys()).toEqual(['syslab.consent']);

    store.withdrawConsent();
    expect(storage.keys()).toEqual([]);
    expect(store.getConsent()).toBeNull();
    expect(store.getGuestId()).not.toBe(id);
  });

  it('ignores a malformed stored id and removes legacy sign-in data', async () => {
    storage.setItem('syslab.consent', JSON.stringify({ v: 1, choice: 'accepted', at: '' }));
    storage.setItem('syslab.guestId', 'admin');
    storage.setItem('auth_token', 'jwt');
    const store = await load();

    store.cleanupLegacyStorage();
    expect(storage.getItem('auth_token')).toBeNull();
    expect(store.ensureGuest().isNew).toBe(true);
    expect(storage.getItem('syslab.guestId')).toMatch(/^guest-/);
  });
});

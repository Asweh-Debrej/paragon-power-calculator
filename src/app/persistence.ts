import { SCHEMA_VERSION, WorkspaceSchema, defaultWorkspace, type Workspace } from './schema';

export const STORAGE_KEY = 'paragon-planner/v1';
export const BACKUP_PREFIX = 'paragon-planner/backup/';

export type LoadNotice =
  | { kind: 'corrupt'; backupKey: string | null }
  | { kind: 'future'; version: number }
  | { kind: 'unavailable' }
  | { kind: 'migrated'; from: number }
  | { kind: 'profile-changed'; from: string };

export interface LoadResult {
  workspace: Workspace;
  notice: LoadNotice | null;
  /** False when saving would overwrite data this build cannot read. */
  canSave: boolean;
}

/** Explicit, tested migrations: version n -> n + 1. None exist yet for real data. */
export type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Record<number, Migration> = {};

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}

export function safeStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = '__pp_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

function backup(storage: StorageLike, raw: string, now: number): string | null {
  const key = `${BACKUP_PREFIX}${now}`;
  try {
    storage.setItem(key, raw);
    return key;
  } catch {
    return null;
  }
}

export function load(
  storage: StorageLike | null,
  profileId: string,
  migrations: Record<number, Migration> = MIGRATIONS,
  now = Date.now(),
): LoadResult {
  const fresh = defaultWorkspace(profileId);
  if (!storage) return { workspace: fresh, notice: { kind: 'unavailable' }, canSave: false };
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { workspace: fresh, notice: { kind: 'unavailable' }, canSave: false };
  }
  if (raw === null) return { workspace: fresh, notice: null, canSave: true };

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {
      workspace: fresh,
      notice: { kind: 'corrupt', backupKey: backup(storage, raw, now) },
      canSave: true,
    };
  }
  const envelope = data as { schema?: unknown; workspace?: unknown };
  const version = typeof envelope?.schema === 'number' ? envelope.schema : NaN;
  if (!Number.isInteger(version) || version < 0) {
    return {
      workspace: fresh,
      notice: { kind: 'corrupt', backupKey: backup(storage, raw, now) },
      canSave: true,
    };
  }
  if (version > SCHEMA_VERSION) {
    // Never reinterpret data from a newer build, and never overwrite it.
    return { workspace: fresh, notice: { kind: 'future', version }, canSave: false };
  }
  let body = envelope.workspace as Record<string, unknown>;
  let migratedFrom: number | null = null;
  try {
    for (let v = version; v < SCHEMA_VERSION; v++) {
      const step = migrations[v];
      if (!step) throw new Error(`No migration from schema ${v}`);
      body = step(body);
      migratedFrom = version;
    }
  } catch {
    return {
      workspace: fresh,
      notice: { kind: 'corrupt', backupKey: backup(storage, raw, now) },
      canSave: true,
    };
  }
  const parsed = WorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return {
      workspace: fresh,
      notice: { kind: 'corrupt', backupKey: backup(storage, raw, now) },
      canSave: true,
    };
  }
  const workspace = parsed.data as Workspace;
  if (migratedFrom !== null) backup(storage, raw, now);
  if (workspace.profileId !== profileId) {
    // Inputs stay valid across rule profiles; derived numbers are always recomputed.
    return {
      workspace: { ...workspace, profileId },
      notice: { kind: 'profile-changed', from: workspace.profileId },
      canSave: true,
    };
  }
  return {
    workspace,
    notice: migratedFrom !== null ? { kind: 'migrated', from: migratedFrom } : null,
    canSave: true,
  };
}

export const serialize = (w: Workspace): string =>
  JSON.stringify({ schema: SCHEMA_VERSION, savedAt: Date.now(), workspace: w });

/** Debounced writer. Reports the first failure once; keeps running in memory. */
export function createSaver(storage: StorageLike | null, onFailure: () => void, delay = 400) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: Workspace | null = null;
  let failed = false;
  const flush = () => {
    timer = null;
    if (!pending || !storage) return;
    const w = pending;
    pending = null;
    try {
      storage.setItem(STORAGE_KEY, serialize(w));
    } catch {
      if (!failed) {
        failed = true;
        onFailure();
      }
    }
  };
  return {
    save(w: Workspace) {
      pending = w;
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
  };
}

/** Offers the stored text as a file download (recovery for corrupt or newer data). */
export function exportRaw(storage: StorageLike | null, key: string = STORAGE_KEY): boolean {
  const raw = storage?.getItem(key);
  if (!raw) return false;
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'paragon-planner-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

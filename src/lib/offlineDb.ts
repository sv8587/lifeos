import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface SyncOp {
  opId: string;
  entityType: 'task' | 'meal_log' | 'skipped_meal' | 'hydration_log';
  entityId: string;
  method: 'UPSERT' | 'DELETE';
  payload?: Record<string, unknown>;
  clientUpdatedAt: string;
}

export interface SyncConflict {
  opId: string;
  entityType: string;
  entityId: string;
  reason: string;
  localPayload?: Record<string, unknown>;
  serverRecord?: Record<string, unknown>;
}

interface LifeOsSchema extends DBSchema {
  cache: {
    key: string;
    value: { key: string; data: unknown; updatedAt: string };
  };
  syncQueue: {
    key: string;
    value: SyncOp;
  };
  conflicts: {
    key: string;
    value: SyncConflict;
  };
}

let dbPromise: Promise<IDBPDatabase<LifeOsSchema>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<LifeOsSchema>('lifeos-offline-v1', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('cache')) {
          db.createObjectStore('cache', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          db.createObjectStore('syncQueue', { keyPath: 'opId' });
        }
        if (!db.objectStoreNames.contains('conflicts')) {
          db.createObjectStore('conflicts', { keyPath: 'opId' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveCache<T>(key: string, data: T): Promise<void> {
  try {
    const db = await getDb();
    await db.put('cache', { key, data, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.warn('Offline cache write skipped:', err);
  }
}

export async function readCache<T>(key: string): Promise<T | null> {
  try {
    const db = await getDb();
    const row = await db.get('cache', key);
    return row ? (row.data as T) : null;
  } catch {
    return null;
  }
}

export async function enqueueSyncOp(op: SyncOp): Promise<void> {
  const db = await getDb();
  await db.put('syncQueue', op);
}

export async function getPendingSyncOps(): Promise<SyncOp[]> {
  const db = await getDb();
  return db.getAll('syncQueue');
}

export async function removeSyncOp(opId: string): Promise<void> {
  const db = await getDb();
  await db.delete('syncQueue', opId);
}

export async function saveConflict(conflict: SyncConflict): Promise<void> {
  const db = await getDb();
  await db.put('conflicts', conflict);
}

export async function getConflicts(): Promise<SyncConflict[]> {
  const db = await getDb();
  return db.getAll('conflicts');
}

export async function removeConflict(opId: string): Promise<void> {
  const db = await getDb();
  await db.delete('conflicts', opId);
}

import type { StateSyncState } from "../types/state";

const DATABASE_NAME = "statesync-local";
const DATABASE_VERSION = 2;
const SNAPSHOTS_STORE = "snapshots";
const OUTBOX_STORE = "outbox";

export interface LocalSnapshotRecord {
  id: string;
  userId: string;
  workspaceId: string;
  state: StateSyncState;
  basedOnSnapshotId: string | null;
  localRevision: string;
  savedAt: string;
}

export interface OutboxRecord extends LocalSnapshotRecord {
  queuedAt: number;
}

let latestQueueTimestamp = 0;

function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function nextQueueTimestamp(): number {
  latestQueueTimestamp = Math.max(Date.now(), latestQueueTimestamp + 1);
  return latestQueueTimestamp;
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction was aborted."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

export class StateSyncIndexedDB {
  private databasePromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.databasePromise) {
      return this.databasePromise;
    }

    this.databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(SNAPSHOTS_STORE)) {
          const snapshots = database.createObjectStore(SNAPSHOTS_STORE, {
            keyPath: "id",
          });
          snapshots.createIndex("byUser", "userId");
        }
        if (!database.objectStoreNames.contains(OUTBOX_STORE)) {
          const outbox = database.createObjectStore(OUTBOX_STORE, {
            keyPath: "id",
          });
          outbox.createIndex("byUserWorkspace", ["userId", "workspaceId"]);
        } else {
          const outbox = request.transaction?.objectStore(OUTBOX_STORE);
          if (outbox && !outbox.indexNames.contains("byUserWorkspace")) {
            outbox.createIndex("byUserWorkspace", ["userId", "workspaceId"]);
          }
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          this.databasePromise = null;
        };
        resolve(database);
      };
      request.onerror = () =>
        reject(request.error ?? new Error("Unable to open StateSync storage."));
      request.onblocked = () =>
        reject(new Error("StateSync storage is blocked by another tab."));
    });

    return this.databasePromise;
  }

  async saveLocal(
    userId: string,
    state: StateSyncState,
    basedOnSnapshotId: string | null,
  ): Promise<OutboxRecord> {
    const database = await this.open();
    const localRevision = makeId();
    const savedAt = new Date().toISOString();
    const snapshotId = `${userId}:${state.workspaceId}`;
    const localRecord: LocalSnapshotRecord = {
      id: snapshotId,
      userId,
      workspaceId: state.workspaceId,
      state,
      basedOnSnapshotId,
      localRevision,
      savedAt,
    };
    const record: OutboxRecord = {
      ...localRecord,
      id: `${snapshotId}:${localRevision}`,
      queuedAt: nextQueueTimestamp(),
    };
    const transaction = database.transaction(
      [SNAPSHOTS_STORE, OUTBOX_STORE],
      "readwrite",
    );
    const completed = transactionComplete(transaction);
    transaction.objectStore(SNAPSHOTS_STORE).put(localRecord);
    const outbox = transaction.objectStore(OUTBOX_STORE);
    const pendingRequest = outbox
      .index("byUserWorkspace")
      .getAll(IDBKeyRange.only([userId, state.workspaceId]));
    pendingRequest.onsuccess = () => {
      for (const pending of pendingRequest.result as OutboxRecord[]) {
        if (pending.state.pageId === state.pageId) {
          outbox.delete(pending.id);
        }
      }
      outbox.put(record);
    };
    await completed;
    return record;
  }

  async getLatestForUser(userId: string): Promise<LocalSnapshotRecord | null> {
    const database = await this.open();
    const transaction = database.transaction(SNAPSHOTS_STORE, "readonly");
    const completed = transactionComplete(transaction);
    const request = transaction
      .objectStore(SNAPSHOTS_STORE)
      .index("byUser")
      .getAll(IDBKeyRange.only(userId));
    const records = await requestResult<LocalSnapshotRecord[]>(request);
    await completed;
    return records.sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] ?? null;
  }

  async getForWorkspace(
    userId: string,
    workspaceId: string,
  ): Promise<LocalSnapshotRecord | null> {
    const database = await this.open();
    const transaction = database.transaction(SNAPSHOTS_STORE, "readonly");
    const completed = transactionComplete(transaction);
    const record = await requestResult<LocalSnapshotRecord | undefined>(
      transaction.objectStore(SNAPSHOTS_STORE).get(`${userId}:${workspaceId}`),
    );
    await completed;
    return record ?? null;
  }

  async replaceLocal(
    userId: string,
    state: StateSyncState,
    basedOnSnapshotId: string | null,
  ): Promise<void> {
    const database = await this.open();
    const record: LocalSnapshotRecord = {
      id: `${userId}:${state.workspaceId}`,
      userId,
      workspaceId: state.workspaceId,
      state,
      basedOnSnapshotId,
      localRevision: makeId(),
      savedAt: new Date().toISOString(),
    };
    const transaction = database.transaction(SNAPSHOTS_STORE, "readwrite");
    const completed = transactionComplete(transaction);
    transaction.objectStore(SNAPSHOTS_STORE).put(record);
    await completed;
  }

  async getOutbox(
    userId: string,
    workspaceId: string,
  ): Promise<OutboxRecord | null> {
    const database = await this.open();
    const transaction = database.transaction(OUTBOX_STORE, "readonly");
    const completed = transactionComplete(transaction);
    const records = await requestResult<OutboxRecord[]>(
      transaction
        .objectStore(OUTBOX_STORE)
        .index("byUserWorkspace")
        .getAll(IDBKeyRange.only([userId, workspaceId])),
    );
    await completed;
    return records.sort((a, b) => a.queuedAt - b.queuedAt)[0] ?? null;
  }

  async markSynced(
    userId: string,
    workspaceId: string,
    localRevision: string,
  ): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(OUTBOX_STORE, "readwrite");
    const store = transaction.objectStore(OUTBOX_STORE);
    const completed = transactionComplete(transaction);
    const request = store
      .index("byUserWorkspace")
      .getAll(IDBKeyRange.only([userId, workspaceId]));
    request.onsuccess = () => {
      for (const record of request.result as OutboxRecord[]) {
        if (record.localRevision === localRevision) {
          store.delete(record.id);
        }
      }
    };
    await completed;
  }

  async updateOutboxBase(
    userId: string,
    workspaceId: string,
    localRevision: string,
    basedOnSnapshotId: string,
  ): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(OUTBOX_STORE, "readwrite");
    const store = transaction.objectStore(OUTBOX_STORE);
    const completed = transactionComplete(transaction);
    const request = store
      .index("byUserWorkspace")
      .getAll(IDBKeyRange.only([userId, workspaceId]));
    request.onsuccess = () => {
      for (const record of request.result as OutboxRecord[]) {
        if (record.localRevision === localRevision) {
          store.put({ ...record, basedOnSnapshotId });
        }
      }
    };
    await completed;
  }

  async discardOutbox(userId: string, workspaceId: string): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(OUTBOX_STORE, "readwrite");
    const completed = transactionComplete(transaction);
    const store = transaction.objectStore(OUTBOX_STORE);
    const request = store
      .index("byUserWorkspace")
      .getAll(IDBKeyRange.only([userId, workspaceId]));
    request.onsuccess = () => {
      for (const record of request.result as OutboxRecord[]) {
        store.delete(record.id);
      }
    };
    await completed;
  }
}

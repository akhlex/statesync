"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LocalStorageDeviceIdentity } from "@/types/device-identity";
import type { Database } from "@/types/database";
import {
  captureState,
  fetchLatestRemoteSnapshot,
  hasRemoteConflict,
  insertRemoteSnapshot,
  restoreRemoteState,
  restoreSnapshot,
  StateSyncIndexedDB,
} from "@/engine/statesync";
import type { StateSyncContext, StateSyncState } from "@/engine/statesync";
import type { RemoteSnapshot } from "@/engine/statesync/synchronization/remote-snapshots";

export type StateSyncStatus =
  | "initializing"
  | "saving"
  | "synced"
  | "offline"
  | "pending"
  | "conflict"
  | "error";

export interface StateSyncConflict {
  localState: StateSyncState;
  localRevision: string;
  remoteSnapshot: RemoteSnapshot;
}

interface UseStateSyncOptions {
  userId: string;
  routeWorkspaceId?: string;
  context: StateSyncContext | null;
  enabled: boolean;
  client: SupabaseClient<Database>;
  onRestore: (state: StateSyncState) => void;
}

export function useStateSync({
  userId,
  routeWorkspaceId,
  context,
  enabled,
  client,
  onRestore,
}: UseStateSyncOptions) {
  const [deviceId, setDeviceId] = useState("");
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [status, setStatus] = useState<StateSyncStatus>("initializing");
  const [error, setError] = useState("");
  const [hasPending, setHasPending] = useState(false);
  const [remoteAvailable, setRemoteAvailable] = useState(false);
  const [remoteSnapshot, setRemoteSnapshot] = useState<RemoteSnapshot | null>(null);
  const [conflict, setConflict] = useState<StateSyncConflict | null>(null);
  const [restoredLocalState, setRestoredLocalState] =
    useState<StateSyncState | null>(null);
  const deviceRef = useRef("");
  const storageRef = useRef<StateSyncIndexedDB | null>(null);
  const baseSnapshotRef = useRef<string | null>(null);
  const inFlightWorkspaces = useRef(new Set<string>());
  const syncDebounceRef = useRef<number | null>(null);
  const restoreHandlerRef = useRef(onRestore);
  const initialRouteWorkspaceId = useRef(routeWorkspaceId);
  const restoredLocalRef = useRef<StateSyncState | null>(null);

  useEffect(() => {
    restoreHandlerRef.current = onRestore;
  }, [onRestore]);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        const identity = new LocalStorageDeviceIdentity(window.localStorage);
        const device = await identity.getOrCreate();
        await identity.update({
          connectivity: navigator.onLine ? "online" : "offline",
        });
        const storage = new StateSyncIndexedDB();
        const local = initialRouteWorkspaceId.current
          ? await storage.getForWorkspace(
              userId,
              initialRouteWorkspaceId.current,
            )
          : await storage.getLatestForUser(userId);

        if (cancelled) {
          return;
        }

        deviceRef.current = device.deviceId;
        storageRef.current = storage;
        setDeviceId(device.deviceId);
        setOnline(navigator.onLine);

        if (local) {
          const state = restoreSnapshot(local.state);
          restoredLocalRef.current = state;
          baseSnapshotRef.current = local.basedOnSnapshotId;
          setRestoredLocalState(state);
          setHasPending(
            Boolean(await storage.getOutbox(userId, local.workspaceId)),
          );
          restoreHandlerRef.current(state);
        }

        setReady(true);
      } catch (initializationError) {
        setError(
          initializationError instanceof Error
            ? initializationError.message
            : "Unable to initialize local StateSync storage.",
        );
        setStatus("error");
        setReady(true);
      }
    }

    void initialize();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const syncOutbox = useCallback(
    async (workspaceId: string): Promise<void> => {
      const storage = storageRef.current;
      const currentDeviceId = deviceRef.current;
      if (!storage || !currentDeviceId) {
        return;
      }
      if (!navigator.onLine) {
        setOnline(false);
        setStatus("offline");
        return;
      }
      if (inFlightWorkspaces.current.has(workspaceId)) {
        return;
      }

      inFlightWorkspaces.current.add(workspaceId);
      try {
        const [pending, latest] = await Promise.all([
          storage.getOutbox(userId, workspaceId),
          fetchLatestRemoteSnapshot(client, userId, workspaceId),
        ]);
        setRemoteSnapshot(latest);

        if (!pending) {
          if (
            latest &&
            restoredLocalRef.current?.workspaceId !== workspaceId
          ) {
            const state = restoreRemoteState(
              latest.state,
              latest.workspace_id,
              latest.device_id,
            );
            await storage.replaceLocal(userId, state, latest.id);
            restoredLocalRef.current = state;
            baseSnapshotRef.current = latest.id;
            setRestoredLocalState(state);
            restoreHandlerRef.current(state);
            setRemoteAvailable(false);
            setHasPending(false);
            setConflict(null);
            setError("");
            setStatus("synced");
            return;
          }
          if (!latest) {
            baseSnapshotRef.current = null;
            setRemoteAvailable(false);
          } else if (latest.device_id === currentDeviceId) {
            baseSnapshotRef.current = latest.id;
            setRemoteAvailable(false);
          } else {
            setRemoteAvailable(latest.id !== baseSnapshotRef.current);
          }
          setHasPending(false);
          setConflict(null);
          setError("");
          setStatus("synced");
          return;
        }

        if (
          latest &&
          hasRemoteConflict(
            pending.basedOnSnapshotId,
            latest.id,
            latest.device_id,
            currentDeviceId,
          )
        ) {
          setHasPending(true);
          setConflict({
            localState: pending.state,
            localRevision: pending.localRevision,
            remoteSnapshot: latest,
          });
          setRemoteAvailable(false);
          setStatus("conflict");
          return;
        }

        const currentPending =
          (await storage.getOutbox(userId, workspaceId)) ?? pending;
        if (
          latest &&
          latest.id !== currentPending.basedOnSnapshotId
        ) {
          await storage.updateOutboxBase(
            userId,
            workspaceId,
            currentPending.localRevision,
            latest.id,
          );
        }

        const preflight = await fetchLatestRemoteSnapshot(
          client,
          userId,
          workspaceId,
        );
        if (
          preflight &&
          hasRemoteConflict(
            currentPending.basedOnSnapshotId,
            preflight.id,
            preflight.device_id,
            currentDeviceId,
          )
        ) {
          setHasPending(true);
          setConflict({
            localState: currentPending.state,
            localRevision: currentPending.localRevision,
            remoteSnapshot: preflight,
          });
          setRemoteSnapshot(preflight);
          setRemoteAvailable(false);
          setStatus("conflict");
          return;
        }

        const basedOnSnapshotId = preflight?.id ?? null;
        setStatus("pending");
        const uploaded = await insertRemoteSnapshot(client, {
          workspaceId,
          userId,
          deviceId: currentDeviceId,
          state: currentPending.state,
          basedOnSnapshotId,
        });
        await storage.markSynced(
          userId,
          workspaceId,
          currentPending.localRevision,
        );

        baseSnapshotRef.current = uploaded.id;
        setRemoteSnapshot(uploaded);
        setRemoteAvailable(false);
        setConflict(null);
        setError("");
        const remaining = await storage.getOutbox(userId, workspaceId);
        setHasPending(Boolean(remaining));
        setStatus(remaining ? "pending" : "synced");
      } catch (syncError) {
        const message =
          syncError instanceof Error
            ? syncError.message
            : "Unable to synchronize this StateSync snapshot.";
        setError(message);
        setStatus(navigator.onLine ? "error" : "offline");
      } finally {
        inFlightWorkspaces.current.delete(workspaceId);
      }
    },
    [client, userId],
  );

  const scheduleSync = useCallback(
    (workspaceId: string) => {
      if (syncDebounceRef.current !== null) {
        window.clearTimeout(syncDebounceRef.current);
      }
      syncDebounceRef.current = window.setTimeout(() => {
        syncDebounceRef.current = null;
        void syncOutbox(workspaceId);
      }, 800);
    },
    [syncOutbox],
  );

  useEffect(
    () => () => {
      if (syncDebounceRef.current !== null) {
        window.clearTimeout(syncDebounceRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    function updateDeviceConnectivity(connectivity: "online" | "offline") {
      try {
        const identity = new LocalStorageDeviceIdentity(window.localStorage);
        void identity.update({ connectivity }).catch((identityError: unknown) => {
          setError(
            identityError instanceof Error
              ? identityError.message
              : "Unable to update device connectivity metadata.",
          );
          setStatus("error");
        });
      } catch (identityError) {
        setError(
          identityError instanceof Error
            ? identityError.message
            : "Unable to update device connectivity metadata.",
        );
        setStatus("error");
      }
    }

    function handleOnline() {
      setOnline(true);
      if (deviceRef.current) {
        updateDeviceConnectivity("online");
      }
    }
    function handleOffline() {
      setOnline(false);
      setStatus("offline");
      if (deviceRef.current) {
        updateDeviceConnectivity("offline");
      }
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const workspaceId = context?.workspaceId ?? "";
  const projectId = context?.projectId ?? null;
  const pageId = context?.pageId ?? null;
  const documentTitle = context?.document?.title ?? null;
  const documentContent = context?.document?.content ?? null;
  const selectionStart = context?.editorSelection?.start ?? null;
  const selectionEnd = context?.editorSelection?.end ?? null;
  const selectionDirection = context?.editorSelection?.direction ?? null;
  const scrollTop = context?.scrollTop ?? 0;
  const selectedTaskId = context?.selectedTaskId ?? null;
  const sidebarOpen = context?.ui.sidebarOpen ?? true;
  const hasContext = context !== null;

  const captureNow = useCallback(async () => {
    if (!ready || !enabled || !context || !deviceId || !workspaceId) {
      return;
    }
    const storage = storageRef.current;
    if (!storage) {
      return;
    }

    const state = captureState(
      {
        workspaceId,
        projectId,
        pageId,
        document:
          pageId && documentTitle !== null && documentContent !== null
            ? { title: documentTitle, content: documentContent }
            : null,
        editorSelection:
          selectionStart === null ||
          selectionEnd === null ||
          selectionDirection === null
            ? null
            : {
                start: selectionStart,
                end: selectionEnd,
                direction: selectionDirection,
              },
        scrollTop,
        selectedTaskId,
        ui: { sidebarOpen },
      },
      deviceId,
    );

    setStatus("saving");
    try {
      const record = await storage.saveLocal(
        userId,
        state,
        baseSnapshotRef.current,
      );
      restoredLocalRef.current = state;
      setRestoredLocalState(state);
      setHasPending(true);
      setConflict((current) =>
        current
          ? {
              ...current,
              localState: state,
              localRevision: record.localRevision,
            }
          : current,
      );
      if (!navigator.onLine) {
        setStatus("offline");
        return;
      }
      setStatus("pending");
      scheduleSync(record.workspaceId);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to persist the local StateSync snapshot.",
      );
      setStatus("error");
    }
  }, [
    context,
    deviceId,
    documentContent,
    documentTitle,
    enabled,
    pageId,
    projectId,
    ready,
    scrollTop,
    selectedTaskId,
    selectionDirection,
    selectionEnd,
    selectionStart,
    sidebarOpen,
    scheduleSync,
    userId,
    workspaceId,
  ]);

  useEffect(() => {
    if (!ready || !enabled || !hasContext || !deviceId || !workspaceId) {
      return;
    }
    const timer = window.setTimeout(() => {
      void captureNow();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [captureNow, deviceId, enabled, hasContext, ready, workspaceId]);

  useEffect(() => {
    function handlePageHide() {
      void captureNow();
    }
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, [captureNow]);

  useEffect(() => {
    if (!ready || !workspaceId) {
      return;
    }
    const firstSync = window.setTimeout(() => {
      void syncOutbox(workspaceId);
    }, 0);
    const interval = window.setInterval(() => {
      void syncOutbox(workspaceId);
    }, 5000);
    return () => {
      window.clearTimeout(firstSync);
      window.clearInterval(interval);
    };
  }, [ready, syncOutbox, workspaceId]);

  useEffect(() => {
    if (ready && online && workspaceId) {
      const request = window.setTimeout(() => {
        void syncOutbox(workspaceId);
      }, 0);
      return () => window.clearTimeout(request);
    }
    return;
  }, [online, ready, syncOutbox, workspaceId]);

  const restoreRemote = useCallback(
    async (snapshot: RemoteSnapshot) => {
      const storage = storageRef.current;
      if (!storage) {
        throw new Error("Local StateSync storage is not ready.");
      }
      const state = restoreRemoteState(
        snapshot.state,
        snapshot.workspace_id,
        snapshot.device_id,
      );
      await storage.replaceLocal(userId, state, snapshot.id);
      await storage.discardOutbox(userId, snapshot.workspace_id);
      restoredLocalRef.current = state;
      baseSnapshotRef.current = snapshot.id;
      setRestoredLocalState(state);
      setHasPending(false);
      setConflict(null);
      setRemoteAvailable(false);
      setRemoteSnapshot(snapshot);
      setError("");
      setStatus("synced");
      restoreHandlerRef.current(state);
    },
    [userId],
  );

  const restoreLatestRemote = useCallback(async () => {
    if (!workspaceId) {
      return;
    }
    try {
      const latest = await fetchLatestRemoteSnapshot(client, userId, workspaceId);
      if (!latest) {
        setError("There is no remote snapshot to restore yet.");
        return;
      }
      await restoreRemote(latest);
    } catch (restoreError) {
      setError(
        restoreError instanceof Error
          ? restoreError.message
          : "Unable to restore the remote StateSync snapshot.",
      );
      setStatus("error");
    }
  }, [client, restoreRemote, userId, workspaceId]);

  const keepLocal = useCallback(async () => {
    if (!conflict || !storageRef.current) {
      return;
    }
    try {
      await storageRef.current.updateOutboxBase(
        userId,
        conflict.localState.workspaceId,
        conflict.localRevision,
        conflict.remoteSnapshot.id,
      );
    } catch (rebaseError) {
      setError(
        rebaseError instanceof Error
          ? rebaseError.message
          : "Unable to rebase the local StateSync snapshot.",
      );
      setStatus("error");
      return;
    }
    baseSnapshotRef.current = conflict.remoteSnapshot.id;
    setConflict(null);
    setRemoteAvailable(false);
    setStatus("pending");
    void syncOutbox(conflict.localState.workspaceId);
  }, [conflict, syncOutbox, userId]);

  const restoreConflictRemote = useCallback(async () => {
    if (!conflict) {
      return;
    }
    try {
      await restoreRemote(conflict.remoteSnapshot);
    } catch (restoreError) {
      setError(
        restoreError instanceof Error
          ? restoreError.message
          : "Unable to restore the conflicting remote snapshot.",
      );
      setStatus("error");
    }
  }, [conflict, restoreRemote]);

  return {
    deviceId,
    ready,
    online,
    status,
    error,
    hasPending,
    remoteAvailable,
    remoteSnapshot,
    conflict,
    restoredLocalState,
    captureNow,
    restoreLatestRemote,
    keepLocal,
    restoreConflictRemote,
  };
}

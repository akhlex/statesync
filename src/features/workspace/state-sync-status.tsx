"use client";

import type {
  StateSyncConflict,
  StateSyncStatus,
} from "./use-state-sync";

interface StateSyncStatusProps {
  status: StateSyncStatus;
  online: boolean;
  error: string;
  remoteAvailable: boolean;
  conflict: StateSyncConflict | null;
  onRestoreLatest: () => void;
  onKeepLocal: () => void;
  onRestoreRemote: () => void;
}

const STATUS_LABELS: Record<StateSyncStatus, string> = {
  initializing: "Starting StateSync",
  saving: "Saving",
  synced: "Synced",
  offline: "Offline",
  pending: "Pending changes",
  conflict: "Conflict detected",
  error: "Sync issue",
};

export function StateSyncStatusBar({
  status,
  online,
  error,
  remoteAvailable,
  conflict,
  onRestoreLatest,
  onKeepLocal,
  onRestoreRemote,
}: StateSyncStatusProps) {
  const label = !online && status !== "conflict" ? "Offline" : STATUS_LABELS[status];

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
      <span
        className={`rounded-full px-2.5 py-1 ${
          status === "conflict" || status === "error"
            ? "bg-amber-100 text-amber-800"
            : !online
              ? "bg-slate-100 text-slate-700"
              : status === "synced"
                ? "bg-emerald-100 text-emerald-800"
                : "bg-blue-50 text-blue-800"
        }`}
        aria-live="polite"
      >
        {label}
      </span>
      {remoteAvailable && !conflict && (
        <button
          type="button"
          onClick={onRestoreLatest}
          className="rounded-md border border-black/10 bg-white px-2.5 py-1 font-medium hover:bg-black/5"
        >
          Restore latest remote
        </button>
      )}
      {conflict && (
        <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-1">
          <span className="px-1 text-amber-900">Another device has a newer snapshot.</span>
          <button
            type="button"
            onClick={onKeepLocal}
            className="rounded-md bg-white px-2 py-1 font-medium text-amber-950 hover:bg-amber-100"
          >
            Keep local version
          </button>
          <button
            type="button"
            onClick={onRestoreRemote}
            className="rounded-md bg-amber-800 px-2 py-1 font-medium text-white hover:bg-amber-900"
          >
            Restore remote version
          </button>
        </div>
      )}
      {error && status === "error" && (
        <span className="max-w-56 truncate text-red-700" title={error}>
          {error}
        </span>
      )}
    </div>
  );
}

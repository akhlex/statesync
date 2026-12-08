"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  LoaderCircle,
  WifiOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const Icon =
    status === "synced"
      ? CheckCircle2
      : status === "offline" || !online
        ? WifiOff
        : status === "conflict" || status === "error"
          ? AlertTriangle
          : status === "pending"
            ? CloudUpload
            : LoaderCircle;

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      <Badge
        variant="outline"
        className={`gap-1.5 px-2.5 py-1 font-medium ${
          status === "conflict" || status === "error"
            ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            : !online
              ? "border-muted-foreground/20 bg-muted text-muted-foreground"
              : status === "synced"
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-primary/15 bg-primary/5 text-muted-foreground"
        }`}
        aria-live="polite"
        aria-label={label}
        title={status === "error" ? error : undefined}
      >
        <Icon className={`size-3.5 ${status === "saving" || status === "initializing" ? "animate-spin" : ""}`} />
        <span className="hidden sm:inline">{label}</span>
      </Badge>
      {remoteAvailable && !conflict && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onRestoreLatest}
          className="h-7 text-xs"
        >
          <CloudUpload />
          Restore
        </Button>
      )}
      {conflict && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/5 p-1">
          <span className="px-2 text-xs text-amber-800 dark:text-amber-200">
            Another device has a newer snapshot.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onKeepLocal} className="h-7 text-xs">
            Keep local
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onRestoreRemote} className="h-7 text-xs">
            Restore remote
          </Button>
        </div>
      )}
    </div>
  );
}

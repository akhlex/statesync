import { restoreSnapshot } from "./restore-state";
import type { StateSyncState } from "../types/state";

export function restoreRemoteState(
  value: unknown,
  workspaceId: string,
  deviceId: string,
): StateSyncState {
  const state = restoreSnapshot(value);
  if (state.workspaceId !== workspaceId || state.deviceId !== deviceId) {
    throw new Error("The remote snapshot identity does not match its record.");
  }
  return state;
}

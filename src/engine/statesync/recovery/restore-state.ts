import { parseState } from "../core/state-codec";
import type { StateSyncState } from "../types/state";

export function restoreSnapshot(value: unknown): StateSyncState {
  const state = parseState(value);
  if (!state) {
    throw new Error("The snapshot has an unsupported or invalid StateSync format.");
  }
  return state;
}

import { describe, expect, it } from "vitest";
import { captureState, parseState, serializeState } from "./state-codec";
import type { StateSyncContext } from "../types/state";
import { hasRemoteConflict } from "../conflicts/detect-conflict";
import { restoreRemoteState } from "../recovery/restore-remote-state";

const context: StateSyncContext = {
  workspaceId: "workspace-1",
  projectId: "project-1",
  pageId: "page-1",
  document: { title: "Draft", content: "Unsaved text" },
  editorSelection: { start: 5, end: 5, direction: "none" },
  scrollTop: 140,
  selectedTaskId: "task-1",
  ui: { sidebarOpen: false },
};

describe("StateSync state model", () => {
  it("round-trips a complete working context as serializable data", () => {
    const state = captureState(context, "device-1", "2026-12-08T10:00:00.000Z");
    const restored = parseState(serializeState(state));

    expect(restored).toEqual(state);
  });

  it("rejects snapshots with an unsupported schema version", () => {
    const state = captureState(context, "device-1");

    expect(parseState({ ...state, schemaVersion: 2 })).toBeNull();
  });

  it("rejects a remote snapshot whose workspace or device does not match", () => {
    const state = captureState(context, "device-1");

    expect(() =>
      restoreRemoteState(serializeState(state), "workspace-2", "device-1"),
    ).toThrow("identity does not match");
  });
});

describe("snapshot conflict detection", () => {
  it("detects a changed base from another device but not the same device", () => {
    expect(hasRemoteConflict("base-1", "remote-2", "device-2", "device-1")).toBe(
      true,
    );
    expect(hasRemoteConflict("base-1", "remote-2", "device-1", "device-1")).toBe(
      false,
    );
  });
});

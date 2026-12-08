import type {
  EditorSelection,
  StateSyncContext,
  StateSyncJson,
  StateSyncState,
} from "../types/state";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isEditorSelection(value: unknown): value is EditorSelection | null {
  if (value === null) {
    return true;
  }
  if (!isRecord(value)) {
    return false;
  }
  return (
    Number.isInteger(value.start) &&
    Number.isInteger(value.end) &&
    Number(value.start) >= 0 &&
    Number(value.end) >= Number(value.start) &&
    (value.direction === "forward" ||
      value.direction === "backward" ||
      value.direction === "none")
  );
}

export function captureState(
  context: StateSyncContext,
  deviceId: string,
  capturedAt = new Date().toISOString(),
): StateSyncState {
  return {
    ...context,
    schemaVersion: 1,
    deviceId,
    capturedAt,
    scrollTop: Number.isFinite(context.scrollTop)
      ? Math.max(0, context.scrollTop)
      : 0,
  };
}

export function serializeState(state: StateSyncState): StateSyncJson {
  return JSON.parse(JSON.stringify(state)) as StateSyncJson;
}

export function parseState(value: unknown): StateSyncState | null {
  if (!isRecord(value) || value.schemaVersion !== 1) {
    return null;
  }
  if (
    typeof value.workspaceId !== "string" ||
    value.workspaceId.length === 0 ||
    !isNullableString(value.projectId) ||
    !isNullableString(value.pageId) ||
    typeof value.deviceId !== "string" ||
    value.deviceId.length === 0 ||
    typeof value.capturedAt !== "string" ||
    !Number.isFinite(Date.parse(value.capturedAt)) ||
    typeof value.scrollTop !== "number" ||
    !Number.isFinite(value.scrollTop) ||
    !isEditorSelection(value.editorSelection) ||
    !isNullableString(value.selectedTaskId) ||
    !isRecord(value.ui) ||
    typeof value.ui.sidebarOpen !== "boolean"
  ) {
    return null;
  }

  let document: StateSyncContext["document"] = null;
  if (value.document !== null) {
    if (
      !isRecord(value.document) ||
      typeof value.document.title !== "string" ||
      typeof value.document.content !== "string"
    ) {
      return null;
    }
    document = {
      title: value.document.title,
      content: value.document.content,
    };
  }

  return {
    schemaVersion: 1,
    workspaceId: value.workspaceId,
    projectId: value.projectId,
    pageId: value.pageId,
    document,
    editorSelection: value.editorSelection,
    scrollTop: value.scrollTop,
    selectedTaskId: value.selectedTaskId,
    ui: { sidebarOpen: value.ui.sidebarOpen },
    deviceId: value.deviceId,
    capturedAt: value.capturedAt,
  };
}

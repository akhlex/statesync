export interface EditorSelection {
  start: number;
  end: number;
  direction: "forward" | "backward" | "none";
}

export interface StateSyncContext {
  workspaceId: string;
  projectId: string | null;
  pageId: string | null;
  document: {
    title: string;
    content: string;
  } | null;
  editorSelection: EditorSelection | null;
  scrollTop: number;
  selectedTaskId: string | null;
  ui: {
    sidebarOpen: boolean;
  };
}

export interface StateSyncState extends StateSyncContext {
  schemaVersion: 1;
  deviceId: string;
  capturedAt: string;
}

export type StateSyncJson =
  | string
  | number
  | boolean
  | null
  | { [key: string]: StateSyncJson | undefined }
  | StateSyncJson[];

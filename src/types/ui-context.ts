import type { EntityId } from "./entities";

export interface ApplicationUiContext {
  activeWorkspaceId: EntityId | null;
  activeProjectId: EntityId | null;
  activePageId: EntityId | null;
  activeTaskId: EntityId | null;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  expandedNavigationIds: EntityId[];
}

export interface PersonalWorkingContext {
  userId: EntityId;
  deviceId: EntityId;
  ui: ApplicationUiContext;
  selectedBlockId: EntityId | null;
  textSelection: TextSelectionContext | null;
  scrollPosition: ScrollPositionContext;
  updatedAt: string;
}

export interface TextSelectionContext {
  anchor: number;
  head: number;
}

export interface ScrollPositionContext {
  x: number;
  y: number;
}

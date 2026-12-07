export type EntityId = string;

export interface TimestampedEntity {
  id: EntityId;
  createdAt: string;
  updatedAt: string;
}

export interface Profile extends TimestampedEntity {
  userId: EntityId;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface Workspace extends TimestampedEntity {
  ownerId: EntityId;
  name: string;
  description: string | null;
}

export type WorkspaceMemberRole = "owner" | "admin" | "member" | "viewer";

export interface WorkspaceMember extends TimestampedEntity {
  workspaceId: EntityId;
  userId: EntityId;
  role: WorkspaceMemberRole;
}

export interface Project extends TimestampedEntity {
  workspaceId: EntityId;
  name: string;
  description: string | null;
  status: "planned" | "active" | "completed" | "archived";
}

export interface Page extends TimestampedEntity {
  workspaceId: EntityId;
  projectId: EntityId | null;
  parentPageId: EntityId | null;
  title: string;
}

export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
export type TaskPriority = "low" | "medium" | "high";

export interface Task extends TimestampedEntity {
  workspaceId: EntityId;
  projectId: EntityId | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: EntityId | null;
  dueAt: string | null;
}

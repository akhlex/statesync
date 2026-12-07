import type { EntityId } from "./entities";

export type WorkflowStatus = "active" | "paused" | "completed" | "cancelled";

export interface WorkflowCheckpoint {
  stageId: EntityId;
  completed: boolean;
  completedAt: string | null;
}

export interface WorkflowContext {
  workflowId: EntityId;
  workflowType: "project_creation" | "task_creation" | "document_creation";
  status: WorkflowStatus;
  currentStageId: EntityId;
  checkpoints: WorkflowCheckpoint[];
  draftValues: Record<string, unknown>;
  selectedEntityIds: EntityId[];
  updatedAt: string;
}

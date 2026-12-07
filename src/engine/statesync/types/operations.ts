export type StateSyncOperationType =
  | "DOCUMENT_CREATED"
  | "BLOCK_UPDATED"
  | "TASK_CREATED"
  | "TASK_STATUS_CHANGED"
  | "WORKFLOW_STAGE_CHANGED";

export interface StateSyncOperationBase {
  operationId: string;
  type: StateSyncOperationType;
  userId: string;
  deviceId: string;
  workspaceId: string;
  targetEntityId: string;
  baseVersion: number;
  timestamp: string;
  causalMetadata: {
    parentOperationIds: string[];
  };
}

export interface DocumentCreatedOperation extends StateSyncOperationBase {
  type: "DOCUMENT_CREATED";
  payload: {
    title: string;
    projectId: string | null;
  };
}

export interface BlockUpdatedOperation extends StateSyncOperationBase {
  type: "BLOCK_UPDATED";
  payload: {
    documentId: string;
    blockId: string;
    patch: Record<string, unknown>;
  };
}

export interface TaskCreatedOperation extends StateSyncOperationBase {
  type: "TASK_CREATED";
  payload: {
    projectId: string | null;
    title: string;
  };
}

export interface TaskStatusChangedOperation extends StateSyncOperationBase {
  type: "TASK_STATUS_CHANGED";
  payload: {
    taskId: string;
    fromStatus: "todo" | "in_progress" | "blocked" | "done";
    toStatus: "todo" | "in_progress" | "blocked" | "done";
  };
}

export interface WorkflowStageChangedOperation extends StateSyncOperationBase {
  type: "WORKFLOW_STAGE_CHANGED";
  payload: {
    workflowId: string;
    fromStageId: string;
    toStageId: string;
    completedStageIds: string[];
  };
}

export type SemanticOperation =
  | DocumentCreatedOperation
  | BlockUpdatedOperation
  | TaskCreatedOperation
  | TaskStatusChangedOperation
  | WorkflowStageChangedOperation;

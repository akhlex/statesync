import { Suspense } from "react";
import { WorkspaceRoute } from "@/features/workspace/workspace-route";

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-neutral-500">Loading workspace…</div>}>
      <WorkspaceRoute />
    </Suspense>
  );
}

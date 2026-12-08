import { Suspense } from "react";
import { WorkspaceRoute } from "@/features/workspace/workspace-route";

interface PageProps {
  params: Promise<{
    workspaceId: string;
    projectId: string;
    pageId: string;
  }>;
}

export default function WorkspacePageRoute({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-neutral-500">Loading page…</div>}>
      <WorkspaceRoute params={params} />
    </Suspense>
  );
}

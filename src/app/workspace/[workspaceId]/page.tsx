import { Suspense } from "react";
import { WorkspaceRoute } from "@/features/workspace/workspace-route";

interface PageProps {
  params: Promise<{ workspaceId: string }>;
}

export default function WorkspaceDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-neutral-500">Loading workspace…</div>}>
      <WorkspaceRoute params={params} />
    </Suspense>
  );
}

import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WorkspaceApp } from "@/features/workspace/workspace-app";

interface RouteParams {
  workspaceId?: string;
  projectId?: string;
  pageId?: string;
}

interface WorkspaceRouteProps {
  params?: Promise<RouteParams>;
}

export async function WorkspaceRoute({ params }: WorkspaceRouteProps) {
  await io();
  const resolvedParams = params ? await params : {};
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in");
  }

  return (
    <WorkspaceApp
      userId={user.id}
      userEmail={user.email ?? "User"}
      initialWorkspaceId={resolvedParams.workspaceId}
      initialProjectId={resolvedParams.projectId}
      initialPageId={resolvedParams.pageId}
    />
  );
}

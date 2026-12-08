"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { StateSyncContext, StateSyncState } from "@/engine/statesync";
import type { Database } from "@/types/database";
import { StateSyncStatusBar } from "./state-sync-status";
import { useStateSync } from "./use-state-sync";

type WorkspaceRow = Database["public"]["Tables"]["workspaces"]["Row"];
type ProjectRow = Database["public"]["Tables"]["projects"]["Row"];
type PageRow = Database["public"]["Tables"]["pages"]["Row"];
type TaskRow = Database["public"]["Tables"]["tasks"]["Row"];

type WorkspaceAuthResult =
  | { userId: string; error?: never }
  | { userId: null; error: string };

interface WorkspaceAppProps {
  userId: string;
  userEmail: string;
  initialWorkspaceId?: string;
  initialProjectId?: string;
  initialPageId?: string;
}

type BrowserSupabaseClient = ReturnType<typeof createSupabaseBrowserClient>;

async function verifyWorkspaceAuth(
  supabase: BrowserSupabaseClient,
  expectedUserId: string,
): Promise<WorkspaceAuthResult> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (process.env.NODE_ENV === "development") {
    console.info("[workspace-auth]", {
      userId: user?.id ?? null,
      sessionExists: Boolean(session),
    });
  }

  if (sessionError) {
    return { userId: null, error: sessionError.message };
  }

  if (userError) {
    return { userId: null, error: userError.message };
  }

  if (!session || !user) {
    return {
      userId: null,
      error: "Your session has expired. Please sign in again.",
    };
  }

  if (session.user.id !== user.id || user.id !== expectedUserId) {
    return {
      userId: null,
      error: "Your browser session does not match this workspace session. Please sign in again.",
    };
  }

  return { userId: user.id };
}

function formatWorkspaceInsertError(error: {
  code: string;
  message: string;
  details: string | null;
  hint: string | null;
}): string {
  return [
    `Code: ${error.code}`,
    `Message: ${error.message}`,
    `Details: ${error.details || "none"}`,
    `Hint: ${error.hint || "none"}`,
  ].join("\n");
}

export function WorkspaceApp(props: WorkspaceAppProps) {
  const [supabase, setSupabase] = useState<BrowserSupabaseClient | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setSupabase(createSupabaseBrowserClient());
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!supabase) {
    return (
      <div className="p-8 text-sm text-neutral-500">
        Loading workspace…
      </div>
    );
  }

  return <WorkspaceAppContent {...props} supabase={supabase} />;
}

interface WorkspaceAppContentProps extends WorkspaceAppProps {
  supabase: BrowserSupabaseClient;
}

function WorkspaceAppContent({
  userId,
  userEmail,
  initialWorkspaceId,
  initialProjectId,
  initialPageId,
  supabase,
}: WorkspaceAppContentProps) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [workspaceDataReady, setWorkspaceDataReady] = useState(false);
  const [error, setError] = useState("");
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([]);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [pages, setPages] = useState<PageRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(initialWorkspaceId ?? "");
  const [activeProjectId, setActiveProjectId] = useState(initialProjectId ?? "");
  const [activePageId, setActivePageId] = useState(initialPageId ?? "");
  const [editorPageId, setEditorPageId] = useState("");
  const [pageTitle, setPageTitle] = useState("");
  const [pageContent, setPageContent] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [newProjectName, setNewProjectName] = useState("");
  const [newPageTitle, setNewPageTitle] = useState("");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [taskProjectId, setTaskProjectId] = useState(initialProjectId ?? "");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [editorSelection, setEditorSelection] =
    useState<StateSyncContext["editorSelection"]>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const workspaceScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollFrameRef = useRef<number | null>(null);
  const pendingEditorRestoreRef = useRef<StateSyncState | null>(null);
  const restoredLocalRef = useRef<StateSyncState | null>(null);
  const activeProjectIdRef = useRef(activeProjectId);
  const activePageIdRef = useRef(activePageId);

  const syncContext = useMemo<StateSyncContext | null>(
    () =>
      activeWorkspaceId
        ? {
            workspaceId: activeWorkspaceId,
            projectId: activeProjectId || null,
            pageId: activePageId || null,
            document: activePageId
              ? { title: pageTitle, content: pageContent }
              : null,
            editorSelection,
            scrollTop,
            selectedTaskId,
            ui: { sidebarOpen },
          }
        : null,
    [
      activePageId,
      activeProjectId,
      activeWorkspaceId,
      editorSelection,
      pageContent,
      pageTitle,
      scrollTop,
      selectedTaskId,
      sidebarOpen,
    ],
  );

  const restoreWorkingState = useCallback(
    (state: StateSyncState) => {
      restoredLocalRef.current = state;
      pendingEditorRestoreRef.current = state;
      setActiveWorkspaceId(state.workspaceId);
      setActiveProjectId(state.projectId ?? "");
      setActivePageId(state.pageId ?? "");
      setEditorPageId(state.pageId ?? "");
      setTaskProjectId(state.projectId ?? "");
      setPageTitle(state.document?.title ?? "");
      setPageContent(state.document?.content ?? "");
      setEditorSelection(state.editorSelection);
      setScrollTop(state.scrollTop);
      setSelectedTaskId(state.selectedTaskId);
      setSidebarOpen(state.ui.sidebarOpen);

      const path =
        state.projectId && state.pageId
          ? `/workspace/${state.workspaceId}/projects/${state.projectId}/pages/${state.pageId}`
          : state.projectId
            ? `/workspace/${state.workspaceId}/projects/${state.projectId}`
            : `/workspace/${state.workspaceId}`;
      if (window.location.pathname !== path) {
        router.replace(path);
      }

      window.requestAnimationFrame(() => {
        if (state.editorSelection && editorRef.current) {
          editorRef.current.setSelectionRange(
            state.editorSelection.start,
            state.editorSelection.end,
            state.editorSelection.direction,
          );
        }
        if (workspaceScrollRef.current) {
          workspaceScrollRef.current.scrollTop = state.scrollTop;
        }
      });
    },
    [router],
  );

  const stateSync = useStateSync({
    userId,
    routeWorkspaceId: initialWorkspaceId,
    context: syncContext,
    enabled: workspaceDataReady,
    client: supabase,
    onRestore: restoreWorkingState,
  });

  useEffect(() => {
    activeProjectIdRef.current = activeProjectId;
    activePageIdRef.current = activePageId;
  }, [activePageId, activeProjectId]);

  useEffect(() => {
    async function loadWorkspaces() {
      setLoading(true);
      setError("");

      const currentAuth = await verifyWorkspaceAuth(supabase, userId);
      if (currentAuth.userId === null) {
        setError(currentAuth.error);
        setLoading(false);
        return;
      }

      const { data, error: workspaceError } = await supabase
        .from("workspaces")
        .select("*")
        .order("created_at", { ascending: true });

      if (workspaceError) {
        setError(workspaceError.message);
        setLoading(false);
        return;
      }

      let resolved = data ?? [];
      if (resolved.length === 0) {
        const insertAuth = await verifyWorkspaceAuth(supabase, userId);
        if (insertAuth.userId === null) {
          setError(insertAuth.error);
          setLoading(false);
          return;
        }

        const { data: created, error: createError } = await supabase
          .from("workspaces")
          .insert({
            owner_id: insertAuth.userId,
            name: "My Workspace",
            description: null,
          })
          .select("*")
          .single();

        if (createError) {
          setError(formatWorkspaceInsertError(createError));
          setLoading(false);
          return;
        }
        resolved = created ? [created] : [];
      }

      setWorkspaces(resolved);
      setActiveWorkspaceId(
        initialWorkspaceId ??
          restoredLocalRef.current?.workspaceId ??
          resolved[0]?.id ??
          "",
      );
      setLoading(false);
    }

    void loadWorkspaces();
  }, [initialWorkspaceId, supabase, userId]);

  useEffect(() => {
    if (!activeWorkspaceId || !stateSync.ready) {
      return;
    }

    async function loadWorkspaceData() {
      setLoading(true);
      setWorkspaceDataReady(false);
      setError("");

      const [projectResult, pageResult, taskResult] = await Promise.all([
        supabase
          .from("projects")
          .select("*")
          .eq("workspace_id", activeWorkspaceId)
          .order("created_at", { ascending: true }),
        supabase
          .from("pages")
          .select("*")
          .eq("workspace_id", activeWorkspaceId)
          .order("position", { ascending: true }),
        supabase
          .from("tasks")
          .select("*")
          .eq("workspace_id", activeWorkspaceId)
          .order("created_at", { ascending: true }),
      ]);

      if (projectResult.error || pageResult.error || taskResult.error) {
        setError(
          projectResult.error?.message ??
            pageResult.error?.message ??
            taskResult.error?.message ??
            "Unable to load workspace data.",
        );
        setWorkspaceDataReady(true);
        setLoading(false);
        return;
      }

      const nextProjects = projectResult.data ?? [];
      const nextPages = pageResult.data ?? [];
      const nextTasks = taskResult.data ?? [];
      setProjects(nextProjects);
      setPages(nextPages);
      setTasks(nextTasks);

      const restoredWorkspaceState =
        restoredLocalRef.current?.workspaceId === activeWorkspaceId
          ? restoredLocalRef.current
          : null;
      const nextProjectId =
        initialProjectId && nextProjects.some((project) => project.id === initialProjectId)
          ? initialProjectId
          : nextProjects.some((project) => project.id === activeProjectIdRef.current)
            ? activeProjectIdRef.current
            : restoredWorkspaceState?.projectId &&
                nextProjects.some(
                  (project) => project.id === restoredWorkspaceState.projectId,
                )
              ? restoredWorkspaceState.projectId
              : nextProjects[0]?.id ?? "";
      setActiveProjectId(nextProjectId);
      setTaskProjectId(restoredWorkspaceState?.projectId ?? nextProjectId);

      const selectedPage =
        nextPages.find((page) => page.id === initialPageId) ??
        nextPages.find((page) => page.id === activePageIdRef.current) ??
        nextPages.find((page) => page.id === restoredWorkspaceState?.pageId) ??
        nextPages.find((page) => page.project_id === nextProjectId) ??
        nextPages[0];
      setActivePageId(selectedPage?.id ?? "");
      setEditorPageId(selectedPage?.id ?? "");
      if (restoredWorkspaceState?.pageId !== selectedPage?.id) {
        setPageTitle(selectedPage?.title ?? "");
        setPageContent(selectedPage?.content ?? "");
        setEditorSelection(null);
      }

      setWorkspaceDataReady(true);
      setLoading(false);
    }

    void loadWorkspaceData();
  }, [
    activeWorkspaceId,
    initialPageId,
    initialProjectId,
    stateSync.ready,
    supabase,
  ]);

  useEffect(() => {
    if (!activePageId || editorPageId !== activePageId || !pageTitle) {
      return;
    }

    const pageId = activePageId;
    const timeout = window.setTimeout(async () => {
      setSaveState("saving");
      const { error: updateError } = await supabase
        .from("pages")
        .update({ title: pageTitle, content: pageContent })
        .eq("id", pageId);

      if (updateError) {
        setSaveState("error");
        setError(updateError.message);
      } else {
        setSaveState("saved");
        setPages((current) =>
          current.map((page) =>
            page.id === pageId
              ? { ...page, title: pageTitle, content: pageContent }
              : page,
          ),
        );
      }
    }, 650);

    return () => window.clearTimeout(timeout);
  }, [
    activePageId,
    editorPageId,
    pageContent,
    pageTitle,
    stateSync.online,
    supabase,
  ]);

  useEffect(() => {
    const restored = pendingEditorRestoreRef.current;
    if (!restored || restored.pageId !== activePageId) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      if (restored.editorSelection && editorRef.current) {
        editorRef.current.setSelectionRange(
          restored.editorSelection.start,
          restored.editorSelection.end,
          restored.editorSelection.direction,
        );
      }
      if (workspaceScrollRef.current) {
        workspaceScrollRef.current.scrollTop = restored.scrollTop;
      }
      pendingEditorRestoreRef.current = null;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activePageId, pageContent, pageTitle]);

  const activeProject = projects.find((project) => project.id === activeProjectId) ?? null;
  const localPageState =
    stateSync.restoredLocalState?.workspaceId === activeWorkspaceId &&
    stateSync.restoredLocalState.pageId === activePageId
      ? stateSync.restoredLocalState
      : null;
  const activePage =
    pages.find((page) => page.id === activePageId) ??
    (localPageState?.document && activePageId
      ? {
          id: activePageId,
          workspace_id: activeWorkspaceId,
          project_id: localPageState.projectId,
          parent_page_id: null,
          title: localPageState.document.title,
          content: localPageState.document.content,
          position: 0,
          created_at: localPageState.capturedAt,
          updated_at: localPageState.capturedAt,
        }
      : null);
  const projectTasks = tasks.filter(
    (task) =>
      task.project_id === activeProjectId ||
      (!task.project_id && Boolean(activeProjectId)),
  );

  function navigateToWorkspace(workspaceId: string) {
    void stateSync.captureNow();
    setActiveWorkspaceId(workspaceId);
    setActiveProjectId("");
    setActivePageId("");
    setEditorPageId("");
    setTaskProjectId("");
    setPageTitle("");
    setPageContent("");
    setEditorSelection(null);
    setScrollTop(0);
    router.push(`/workspace/${workspaceId}`);
  }

  function navigateToProject(projectId: string) {
    void stateSync.captureNow();
    setActiveProjectId(projectId);
    setActivePageId("");
    setEditorPageId("");
    setTaskProjectId(projectId);
    setPageTitle("");
    setPageContent("");
    setEditorSelection(null);
    setScrollTop(0);
    router.push(`/workspace/${activeWorkspaceId}/projects/${projectId}`);
  }

  function navigateToPage(projectId: string, pageId: string, selectedPage?: PageRow) {
    void stateSync.captureNow();
    setActiveProjectId(projectId);
    setActivePageId(pageId);
    setEditorPageId(pageId);
    setTaskProjectId(projectId);
    const page = selectedPage ?? pages.find((item) => item.id === pageId);
    setPageTitle(page?.title ?? "");
    setPageContent(page?.content ?? "");
    setEditorSelection(null);
    setScrollTop(0);
    router.push(
      `/workspace/${activeWorkspaceId}/projects/${projectId}/pages/${pageId}`,
    );
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newProjectName.trim();
    if (!name || !activeWorkspaceId) {
      return;
    }

    const { data, error: createError } = await supabase
      .from("projects")
      .insert({
        workspace_id: activeWorkspaceId,
        name,
        description: null,
        status: "active",
      })
      .select("*")
      .single();

    if (createError) {
      setError(createError.message);
      return;
    }

    setProjects((current) => [...current, data]);
    setNewProjectName("");
    navigateToProject(data.id);
  }

  async function renameProject(project: ProjectRow) {
    const name = window.prompt("Rename project", project.name)?.trim();
    if (!name || name === project.name) {
      return;
    }

    const { error: renameError } = await supabase
      .from("projects")
      .update({ name })
      .eq("id", project.id);

    if (renameError) {
      setError(renameError.message);
      return;
    }

    setProjects((current) =>
      current.map((item) => (item.id === project.id ? { ...item, name } : item)),
    );
  }

  async function createPage(parentPageId: string | null = null) {
    const title = newPageTitle.trim() || "Untitled";
    if (!activeWorkspaceId) {
      return;
    }

    const siblingCount = pages.filter(
      (page) =>
        page.project_id === activeProjectId &&
        page.parent_page_id === parentPageId,
    ).length;

    const { data, error: createError } = await supabase
      .from("pages")
      .insert({
        workspace_id: activeWorkspaceId,
        project_id: activeProjectId || null,
        parent_page_id: parentPageId,
        title,
        position: siblingCount,
      })
      .select("*")
      .single();

    if (createError) {
      setError(createError.message);
      return;
    }

    setPages((current) => [...current, data]);
    setNewPageTitle("");
    navigateToPage(data.project_id ?? activeProjectId, data.id, data);
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTaskTitle.trim();
    if (!title || !activeWorkspaceId) {
      return;
    }

    const { data, error: createError } = await supabase
      .from("tasks")
      .insert({
        workspace_id: activeWorkspaceId,
        project_id: taskProjectId || null,
        title,
        description: null,
        status: "todo",
        priority: "medium",
        assignee_id: null,
        due_at: null,
      })
      .select("*")
      .single();

    if (createError) {
      setError(createError.message);
      return;
    }

    setTasks((current) => [...current, data]);
    setNewTaskTitle("");
  }

  async function updateTaskStatus(task: TaskRow, status: TaskRow["status"]) {
    const { error: updateError } = await supabase
      .from("tasks")
      .update({ status })
      .eq("id", task.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setTasks((current) =>
      current.map((item) => (item.id === task.id ? { ...item, status } : item)),
    );
  }

  async function renameTask(task: TaskRow) {
    const title = window.prompt("Rename task", task.title)?.trim();
    if (!title || title === task.title) {
      return;
    }

    const { error: updateError } = await supabase
      .from("tasks")
      .update({ title })
      .eq("id", task.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setTasks((current) =>
      current.map((item) => (item.id === task.id ? { ...item, title } : item)),
    );
  }

  function renderPageTree(parentId: string | null, depth = 0) {
    return pages
      .filter(
        (page) =>
          page.project_id === activeProjectId &&
          page.parent_page_id === parentId,
      )
      .map((page) => (
        <div key={page.id}>
          <button
            type="button"
            onClick={() => navigateToPage(page.project_id ?? activeProjectId, page.id)}
            className={`group flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm ${
              activePageId === page.id
                ? "bg-[#ecece8] font-medium text-[#171717]"
                : "text-[#555]"
            }`}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
          >
            <span className="mr-2 text-[#9a9a96]">◦</span>
            <span className="truncate">{page.title}</span>
          </button>
          {renderPageTree(page.id, depth + 1)}
        </div>
      ));
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] text-[#171717]">
      <div className="flex h-screen overflow-hidden">
        {sidebarOpen && (
          <aside className="flex w-[260px] shrink-0 flex-col border-r border-black/8 bg-[#f4f4f1]">
            <div className="flex h-14 items-center justify-between px-4">
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#777] hover:bg-black/5"
                aria-label="Collapse sidebar"
              >
                ‹
              </button>
              <select
                value={activeWorkspaceId}
                onChange={(event) => navigateToWorkspace(event.target.value)}
                className="max-w-[170px] rounded-md bg-transparent px-2 py-1 text-sm font-semibold outline-none"
                aria-label="Workspace"
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>
                    {workspace.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-4">
              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between px-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9a9a96]">
                    Projects
                  </p>
                </div>
                {projects.map((project) => (
                  <div
                    key={project.id}
                    className={`group flex items-center rounded-md ${
                      activeProjectId === project.id ? "bg-[#e9e9e5]" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => navigateToProject(project.id)}
                      className="flex-1 px-2 py-1.5 text-left text-sm"
                    >
                      {project.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => void renameProject(project)}
                      className="mr-1 hidden rounded px-1.5 py-1 text-xs text-[#777] group-hover:block"
                      aria-label={`Rename ${project.name}`}
                    >
                      edit
                    </button>
                  </div>
                ))}
                <form onSubmit={createProject} className="mt-2 flex gap-1 px-1">
                  <input
                    value={newProjectName}
                    onChange={(event) => setNewProjectName(event.target.value)}
                    placeholder="+ New project"
                    className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1.5 text-sm placeholder:text-[#9a9a96] focus:border-black/10 focus:bg-white"
                  />
                </form>
              </div>

              {activeProject && (
                <div>
                  <div className="mb-2 flex items-center justify-between px-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9a9a96]">
                      Pages
                    </p>
                  </div>
                  {renderPageTree(null)}
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void createPage(null);
                    }}
                    className="mt-2 flex gap-1 px-1"
                  >
                    <input
                      value={newPageTitle}
                      onChange={(event) => setNewPageTitle(event.target.value)}
                      placeholder="+ New page"
                      className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1.5 text-sm placeholder:text-[#9a9a96] focus:border-black/10 focus:bg-white"
                    />
                  </form>
                  {activePageId && (
                    <button
                      type="button"
                      onClick={() => void createPage(activePageId)}
                      className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-xs text-[#777] hover:bg-black/5"
                    >
                      + Subpage under current page
                    </button>
                  )}
                </div>
              )}
            </div>

            <form
              action="/auth/signout"
              method="post"
              className="border-t border-black/8 px-4 py-3"
            >
              <div className="mb-2 truncate text-xs text-[#777]">{userEmail}</div>
              <button
                type="submit"
                className="text-sm font-medium text-[#555] hover:text-[#171717]"
              >
                Sign out
              </button>
            </form>
          </aside>
        )}

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/8 bg-white px-5">
            <div className="flex items-center gap-2">
              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#777] hover:bg-black/5"
                  aria-label="Open sidebar"
                >
                  ›
                </button>
              )}
              <div className="text-sm text-[#777]">
                {activeProject?.name ?? "Workspace"}
                {activePage ? <span> / {activePage.title}</span> : null}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <StateSyncStatusBar
                status={stateSync.status}
                online={stateSync.online}
                error={stateSync.error}
                remoteAvailable={stateSync.remoteAvailable}
                conflict={stateSync.conflict}
                onRestoreLatest={() => void stateSync.restoreLatestRemote()}
                onKeepLocal={() => void stateSync.keepLocal()}
                onRestoreRemote={() => void stateSync.restoreConflictRemote()}
              />
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ecece8] text-xs font-semibold">
                {userEmail.slice(0, 2).toUpperCase()}
              </div>
            </div>
          </header>

          <div
            ref={workspaceScrollRef}
            onScroll={(event) => {
              const nextScrollTop = Math.round(event.currentTarget.scrollTop);
              if (scrollFrameRef.current !== null) {
                window.cancelAnimationFrame(scrollFrameRef.current);
              }
              scrollFrameRef.current = window.requestAnimationFrame(() => {
                setScrollTop(nextScrollTop);
                scrollFrameRef.current = null;
              });
            }}
            className="flex-1 overflow-y-auto"
          >
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-[#777]">
                Loading workspace...
              </div>
            ) : error && !localPageState ? (
              <div className="mx-auto mt-10 max-w-2xl whitespace-pre-wrap rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            ) : !activeProject && !activePage ? (
              <div className="mx-auto mt-16 max-w-xl text-center">
                <h1 className="text-2xl font-semibold">Create your first project</h1>
                <p className="mt-2 text-sm text-[#777]">
                  Projects keep pages and tasks organized.
                </p>
              </div>
            ) : !activePage ? (
              <div className="mx-auto mt-16 max-w-xl">
                <h1 className="text-2xl font-semibold">
                  {activeProject?.name ?? "Project"}
                </h1>
                <p className="mt-2 text-sm text-[#777]">
                  Create a page to start writing.
                </p>
                <button
                  type="button"
                  onClick={() => void createPage(null)}
                  className="mt-6 rounded-lg bg-[#171717] px-4 py-2 text-sm font-medium text-white"
                >
                  Create page
                </button>
              </div>
            ) : (
              <div className="mx-auto max-w-5xl px-8 py-10">
                <div className="mb-8">
                  <input
                    value={pageTitle}
                    onChange={(event) => setPageTitle(event.target.value)}
                    className="w-full border-none bg-transparent text-4xl font-semibold outline-none"
                    aria-label="Page title"
                  />
                  <div className="mt-2 h-5 text-xs text-[#777]">
                    {saveState === "saving"
                      ? "Saving..."
                      : saveState === "error"
                        ? "Could not save"
                        : "Saved"}
                  </div>
                </div>

                <textarea
                  ref={editorRef}
                  value={pageContent}
                  onChange={(event) => {
                    setPageContent(event.currentTarget.value);
                    setEditorSelection({
                      start: event.currentTarget.selectionStart,
                      end: event.currentTarget.selectionEnd,
                      direction: event.currentTarget.selectionDirection,
                    });
                  }}
                  onSelect={(event) =>
                    setEditorSelection({
                      start: event.currentTarget.selectionStart,
                      end: event.currentTarget.selectionEnd,
                      direction: event.currentTarget.selectionDirection,
                    })
                  }
                  placeholder="Start writing..."
                  className="min-h-[280px] w-full resize-none rounded-xl border border-transparent bg-white px-6 py-5 text-[15px] leading-7 shadow-[0_8px_30px_rgba(0,0,0,0.04)] outline-none focus:border-black/10"
                />

                <div className="mt-10">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Tasks</h2>
                    <span className="text-xs text-[#777]">
                      {projectTasks.length} tasks
                    </span>
                  </div>
                  <form
                    onSubmit={createTask}
                    className="mb-3 flex gap-2"
                  >
                    <input
                      value={newTaskTitle}
                      onChange={(event) => setNewTaskTitle(event.target.value)}
                      placeholder="Add a task"
                      className="flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-black/30"
                    />
                    <select
                      value={taskProjectId}
                      onChange={(event) => setTaskProjectId(event.target.value)}
                      aria-label="Task project"
                      className="rounded-lg border border-black/10 bg-white px-2 py-2 text-sm outline-none"
                    >
                      <option value="">Workspace-wide</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#171717] px-4 py-2 text-sm font-medium text-white"
                    >
                      Add
                    </button>
                  </form>
                  <div className="space-y-2">
                    {projectTasks.map((task) => (
                      <div
                        key={task.id}
                        className={`flex items-center gap-3 rounded-lg border bg-white px-3 py-2.5 ${
                          selectedTaskId === task.id
                            ? "border-blue-300"
                            : "border-black/8"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void updateTaskStatus(
                              task,
                              task.status === "done" ? "todo" : "done",
                            )
                          }
                          className={`h-4 w-4 rounded border ${
                            task.status === "done"
                              ? "border-[#171717] bg-[#171717]"
                              : "border-black/20"
                          }`}
                          aria-label="Toggle task"
                        />
                        <button
                          type="button"
                          aria-label={
                            selectedTaskId === task.id
                              ? `Deselect ${task.title}`
                              : `Select ${task.title}`
                          }
                          aria-pressed={selectedTaskId === task.id}
                          onClick={() =>
                            setSelectedTaskId((current) =>
                              current === task.id ? null : task.id,
                            )
                          }
                          className="rounded px-1 text-xs text-[#777] hover:bg-black/5"
                        >
                          {selectedTaskId === task.id ? "Selected" : "Select"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void renameTask(task)}
                          className={`flex-1 text-left text-sm ${
                            task.status === "done"
                              ? "text-[#999] line-through"
                              : ""
                          }`}
                        >
                          {task.title}
                        </button>
                        <select
                          value={task.status}
                          onChange={(event) =>
                            void updateTaskStatus(
                              task,
                              event.target.value as TaskRow["status"],
                            )
                          }
                          className="rounded-md border border-black/10 bg-white px-2 py-1 text-xs outline-none"
                        >
                          <option value="todo">To do</option>
                          <option value="in_progress">In progress</option>
                          <option value="blocked">Blocked</option>
                          <option value="done">Done</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

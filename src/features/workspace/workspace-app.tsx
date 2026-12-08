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
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderKanban,
  Layers3,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  UserRound,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ModeToggle } from "@/components/mode-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
  const [renamingProject, setRenamingProject] = useState<ProjectRow | null>(null);
  const [projectNameDraft, setProjectNameDraft] = useState("");
  const [renamingTask, setRenamingTask] = useState<TaskRow | null>(null);
  const [taskTitleDraft, setTaskTitleDraft] = useState("");
  const [taskProjectId, setTaskProjectId] = useState(initialProjectId ?? "");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [editorSelection, setEditorSelection] =
    useState<StateSyncContext["editorSelection"]>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const workspaceScrollRef = useRef<HTMLDivElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const mobileProjectInputRef = useRef<HTMLInputElement | null>(null);
  const pageInputRef = useRef<HTMLInputElement | null>(null);
  const mobilePageInputRef = useRef<HTMLInputElement | null>(null);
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
    setMobileNavOpen(false);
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
    setMobileNavOpen(false);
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
    setMobileNavOpen(false);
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

  function openRenameProject(project: ProjectRow) {
    setRenamingProject(project);
    setProjectNameDraft(project.name);
  }

  async function renameProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const project = renamingProject;
    const name = projectNameDraft.trim();
    if (!project || !name) {
      return;
    }
    if (name === project.name) {
      setRenamingProject(null);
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
    setRenamingProject(null);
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

  function openRenameTask(task: TaskRow) {
    setRenamingTask(task);
    setTaskTitleDraft(task.title);
  }

  async function renameTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const task = renamingTask;
    const title = taskTitleDraft.trim();
    if (!task || !title) {
      return;
    }
    if (title === task.title) {
      setRenamingTask(null);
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
    setRenamingTask(null);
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
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              navigateToPage(page.project_id ?? activeProjectId, page.id)
            }
            className={`h-8 w-full justify-start gap-2 rounded-md px-2 text-left text-sm font-normal ${
              activePageId === page.id
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-sidebar-foreground/75"
            }`}
            style={{ paddingLeft: `${10 + depth * 14}px` }}
          >
            <FileText className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{page.title}</span>
          </Button>
          {renderPageTree(page.id, depth + 1)}
        </div>
      ));
  }

  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );

  function sidebarPanel(mobile = false) {
    return (
      <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
        <div className="flex h-16 shrink-0 items-center gap-3 px-4">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Layers3 className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-tight">StateSync</p>
            <p className="truncate text-xs text-muted-foreground">Workspace</p>
          </div>
          {!mobile && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Collapse sidebar"
                >
                  <PanelLeftClose />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Collapse sidebar</TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="px-3 pb-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full justify-between bg-background/70 px-3"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                    <Layers3 className="size-3.5" />
                  </span>
                  <span className="truncate text-sm">
                    {activeWorkspace?.name ?? "Select workspace"}
                  </span>
                </span>
                <ChevronDown className="size-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuLabel>Switch workspace</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {workspaces.map((workspace) => (
                <DropdownMenuItem
                  key={workspace.id}
                  onSelect={() => navigateToWorkspace(workspace.id)}
                >
                  <Layers3 />
                  <span className="truncate">{workspace.name}</span>
                  {workspace.id === activeWorkspaceId && (
                    <Check className="ml-auto" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <Separator />

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          <section>
            <div className="mb-2 flex items-center justify-between px-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Projects
              </p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="New project"
                    onClick={() =>
                      (mobile ? mobileProjectInputRef : projectInputRef).current?.focus()
                    }
                  >
                    <Plus />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Create project</TooltipContent>
              </Tooltip>
            </div>
            <div className="space-y-0.5">
              {projects.map((project) => (
                <div
                  key={project.id}
                  className={`group flex items-center rounded-md ${
                    activeProjectId === project.id
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70"
                  }`}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => navigateToProject(project.id)}
                    className="h-9 min-w-0 flex-1 justify-start gap-2.5 rounded-r-none px-2.5 text-left font-normal"
                  >
                    <FolderKanban className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{project.name}</span>
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="mr-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        aria-label={`Actions for ${project.name}`}
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => openRenameProject(project)}
                      >
                        <Pencil /> Rename project
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </div>
            <form onSubmit={createProject} className="mt-2 flex gap-1">
              <Input
                ref={mobile ? mobileProjectInputRef : projectInputRef}
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.target.value)}
                placeholder="New project"
                aria-label="New project name"
                className="h-8 border-transparent bg-transparent px-2 text-sm shadow-none hover:border-input focus-visible:bg-background"
              />
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label="Create project"
                disabled={!newProjectName.trim()}
              >
                <Plus />
              </Button>
            </form>
          </section>

          {activeProject && (
            <section>
              <div className="mb-2 flex items-center justify-between px-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Pages
                </p>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="New page"
                      onClick={() =>
                        (mobile ? mobilePageInputRef : pageInputRef).current?.focus()
                      }
                    >
                      <Plus />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Create page</TooltipContent>
                </Tooltip>
              </div>
              <div className="space-y-0.5">{renderPageTree(null)}</div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void createPage(null);
                }}
                className="mt-2 flex gap-1"
              >
                <Input
                  ref={mobile ? mobilePageInputRef : pageInputRef}
                  value={newPageTitle}
                  onChange={(event) => setNewPageTitle(event.target.value)}
                  placeholder="New page"
                  aria-label="New page title"
                  className="h-8 border-transparent bg-transparent px-2 text-sm shadow-none hover:border-input focus-visible:bg-background"
                />
                <Button
                  type="submit"
                  variant="ghost"
                  size="icon"
                  aria-label="Create page"
                  disabled={!newPageTitle.trim()}
                >
                  <Plus />
                </Button>
              </form>
              {activePageId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void createPage(activePageId)}
                  className="mt-1 h-8 w-full justify-start gap-2 px-2 text-xs text-muted-foreground"
                >
                  <FileText />
                  New subpage
                </Button>
              )}
            </section>
          )}
        </nav>

        <Separator />
        <div className="flex shrink-0 items-center gap-2 p-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
            <UserRound className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{userEmail}</p>
            <p className="text-xs text-muted-foreground">Personal account</p>
          </div>
          <form action="/auth/signout" method="post">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="submit"
                  variant="ghost"
                  size="icon"
                  aria-label="Sign out"
                >
                  <LogOut />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Sign out</TooltipContent>
            </Tooltip>
          </form>
        </div>
      </div>
    );
  }

  return (
    <main className="h-dvh overflow-hidden bg-background text-foreground">
      <div className="flex h-full overflow-hidden">
        {sidebarOpen && (
          <aside className="hidden w-[260px] shrink-0 border-r md:block">
            {sidebarPanel()}
          </aside>
        )}

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/95 px-3 backdrop-blur md:px-6">
            <div className="flex items-center gap-2">
              <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                <SheetTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label="Open navigation"
                  >
                    <Menu />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[290px] p-0">
                  {sidebarPanel(true)}
                </SheetContent>
              </Sheet>
              {!sidebarOpen && (
                <Button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  variant="ghost"
                  size="icon"
                  className="hidden md:inline-flex"
                  aria-label="Open sidebar"
                >
                  <PanelLeftOpen />
                </Button>
              )}
              <div className="min-w-0">
                <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
                  <span>{activeWorkspace?.name ?? "Workspace"}</span>
                  <ChevronRight className="size-3" />
                  <span>{activeProject?.name ?? "Overview"}</span>
                </div>
                <p className="truncate text-sm font-medium">
                  {activePage?.title ?? activeProject?.name ?? "Workspace"}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2 md:gap-3">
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
              <ModeToggle />
              <div className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold sm:flex">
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
            className="flex-1 overflow-y-auto bg-muted/20"
          >
            {loading ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <span className="size-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
                Loading workspace…
              </div>
            ) : error && !localPageState ? (
              <div className="mx-auto mt-8 max-w-2xl px-4">
                <Card className="border-destructive/30">
                  <CardContent className="whitespace-pre-wrap pt-6 text-sm text-destructive">
                    {error}
                  </CardContent>
                </Card>
              </div>
            ) : !activeProject && !activePage ? (
              <div className="mx-auto mt-20 max-w-xl px-5 text-center">
                <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <FolderKanban className="size-7" />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight">Create your first project</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Projects keep pages and tasks organized.
                </p>
                <form onSubmit={createProject} className="mx-auto mt-6 flex max-w-sm gap-2">
                  <Input
                    value={newProjectName}
                    onChange={(event) => setNewProjectName(event.target.value)}
                    placeholder="Project name"
                    aria-label="Project name"
                  />
                  <Button type="submit" disabled={!newProjectName.trim()}>
                    <Plus /> Create
                  </Button>
                </form>
              </div>
            ) : !activePage ? (
              <div className="mx-auto mt-16 max-w-3xl px-5">
                <Badge variant="secondary" className="mb-4">Project</Badge>
                <h1 className="text-3xl font-semibold tracking-tight">
                  {activeProject?.name ?? "Project"}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Create a page to start writing.
                </p>
                <Button
                  type="button"
                  onClick={() => void createPage(null)}
                  className="mt-6"
                >
                  <Plus />
                  Create page
                </Button>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-4xl px-5 py-8 md:px-10 md:py-12">
                <div className="mb-7">
                  <Input
                    value={pageTitle}
                    onChange={(event) => setPageTitle(event.target.value)}
                    className="h-auto border-none bg-transparent px-0 py-1 text-3xl font-semibold tracking-tight shadow-none focus-visible:ring-0 md:text-4xl"
                    aria-label="Page title"
                  />
                  <div className="mt-2 flex h-5 items-center gap-1.5 text-xs text-muted-foreground">
                    {saveState === "saving" ? (
                      <><span className="size-2 animate-pulse rounded-full bg-primary" /> Saving changes…</>
                    ) : saveState === "error" ? (
                      <><span className="size-2 rounded-full bg-destructive" /> Could not save</>
                    ) : (
                      <><Check className="size-3.5 text-emerald-600 dark:text-emerald-400" /> All changes saved</>
                    )}
                  </div>
                </div>

                <Textarea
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
                  className="min-h-[320px] w-full resize-y rounded-xl border-border/70 bg-card px-5 py-5 text-[15px] leading-7 shadow-sm focus-visible:ring-1 md:px-7"
                />

                <section className="mt-10">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold tracking-tight">Tasks</h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">Keep track of work for this project</p>
                    </div>
                    <Badge variant="secondary">
                      {projectTasks.length} {projectTasks.length === 1 ? "task" : "tasks"}
                    </Badge>
                  </div>
                  <Card className="shadow-sm">
                    <CardContent className="p-3 md:p-4">
                      <form onSubmit={createTask} className="mb-4 flex flex-col gap-2 sm:flex-row">
                        <Input
                          value={newTaskTitle}
                          onChange={(event) => setNewTaskTitle(event.target.value)}
                          placeholder="Add a task"
                          aria-label="New task title"
                          className="min-w-0 flex-1"
                        />
                        <select
                          value={taskProjectId}
                          onChange={(event) => setTaskProjectId(event.target.value)}
                          aria-label="Task project"
                          className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                        >
                          <option value="">Workspace-wide</option>
                          {projects.map((project) => (
                            <option key={project.id} value={project.id}>{project.name}</option>
                          ))}
                        </select>
                        <Button type="submit" disabled={!newTaskTitle.trim()}>
                          <Plus /> Add task
                        </Button>
                      </form>
                      {projectTasks.length === 0 ? (
                        <div className="rounded-lg border border-dashed py-8 text-center">
                          <p className="text-sm font-medium">No tasks yet</p>
                          <p className="mt-1 text-xs text-muted-foreground">Add a task above to get started.</p>
                        </div>
                      ) : (
                        <div className="divide-y">
                          {projectTasks.map((task) => (
                            <div
                              key={task.id}
                              className={`flex min-w-0 items-center gap-2 py-2.5 first:pt-0 last:pb-0 ${
                                selectedTaskId === task.id ? "bg-primary/5" : ""
                              }`}
                            >
                              <Button
                                type="button"
                                variant={task.status === "done" ? "default" : "outline"}
                                size="icon-sm"
                                onClick={() => void updateTaskStatus(task, task.status === "done" ? "todo" : "done")}
                                aria-label={task.status === "done" ? "Mark task incomplete" : "Mark task complete"}
                              >
                                {task.status === "done" && <Check />}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setSelectedTaskId((current) => current === task.id ? null : task.id)}
                                aria-pressed={selectedTaskId === task.id}
                                className={`min-w-0 flex-1 justify-start truncate px-2 text-left font-normal ${
                                  task.status === "done" ? "text-muted-foreground line-through" : ""
                                }`}
                              >
                                {task.title}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => openRenameTask(task)}
                                aria-label={`Rename ${task.title}`}
                                className="shrink-0"
                              >
                                <Pencil />
                              </Button>
                              <select
                                value={task.status}
                                onChange={(event) => void updateTaskStatus(task, event.target.value as TaskRow["status"])}
                                aria-label={`Status for ${task.title}`}
                                className="h-7 max-w-[125px] rounded-md border border-input bg-background px-2 text-xs text-foreground"
                              >
                                <option value="todo">To do</option>
                                <option value="in_progress">In progress</option>
                                <option value="blocked">Blocked</option>
                                <option value="done">Done</option>
                              </select>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </section>
              </div>
            )}
          </div>
        </section>
      </div>
      <Dialog
        open={Boolean(renamingProject)}
        onOpenChange={(open) => {
          if (!open) setRenamingProject(null);
        }}
      >
        <DialogContent>
          <form onSubmit={renameProject}>
            <DialogHeader>
              <DialogTitle>Rename project</DialogTitle>
              <DialogDescription>Choose a clear name for this project.</DialogDescription>
            </DialogHeader>
            <Input
              autoFocus
              value={projectNameDraft}
              onChange={(event) => setProjectNameDraft(event.target.value)}
              className="my-4"
              aria-label="Project name"
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenamingProject(null)}>Cancel</Button>
              <Button type="submit" disabled={!projectNameDraft.trim()}>Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(renamingTask)}
        onOpenChange={(open) => {
          if (!open) setRenamingTask(null);
        }}
      >
        <DialogContent>
          <form onSubmit={renameTask}>
            <DialogHeader>
              <DialogTitle>Rename task</DialogTitle>
              <DialogDescription>Update the task title.</DialogDescription>
            </DialogHeader>
            <Input
              autoFocus
              value={taskTitleDraft}
              onChange={(event) => setTaskTitleDraft(event.target.value)}
              className="my-4"
              aria-label="Task title"
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenamingTask(null)}>Cancel</Button>
              <Button type="submit" disabled={!taskTitleDraft.trim()}>Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}

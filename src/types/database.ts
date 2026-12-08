export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_id_fkey",
            columns: ["id"],
            isOneToOne: true,
            referencedRelation: "users",
            referencedColumns: ["id"],
          },
        ];
      };
      workspaces: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspaces_owner_id_fkey",
            columns: ["owner_id"],
            isOneToOne: false,
            referencedRelation: "users",
            referencedColumns: ["id"],
          },
        ];
      };
      workspace_members: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          role: "owner" | "admin" | "member";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          role: "owner" | "admin" | "member";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          role?: "owner" | "admin" | "member";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "workspace_members_user_id_fkey",
            columns: ["user_id"],
            isOneToOne: false,
            referencedRelation: "users",
            referencedColumns: ["id"],
          },
        ];
      };
      projects: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          status: "planned" | "active" | "completed" | "archived";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          status?: "planned" | "active" | "completed" | "archived";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          description?: string | null;
          status?: "planned" | "active" | "completed" | "archived";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"],
          },
        ];
      };
      pages: {
        Row: {
          id: string;
          workspace_id: string;
          project_id: string | null;
          parent_page_id: string | null;
          title: string;
          content: string;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          project_id?: string | null;
          parent_page_id?: string | null;
          title: string;
          content?: string;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          project_id?: string | null;
          parent_page_id?: string | null;
          title?: string;
          content?: string;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pages_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "pages_project_workspace_fkey",
            columns: ["project_id", "workspace_id"],
            isOneToOne: false,
            referencedRelation: "projects",
            referencedColumns: ["id", "workspace_id"],
          },
          {
            foreignKeyName: "pages_parent_workspace_fkey",
            columns: ["parent_page_id", "workspace_id"],
            isOneToOne: false,
            referencedRelation: "pages",
            referencedColumns: ["id", "workspace_id"],
          },
        ];
      };
      tasks: {
        Row: {
          id: string;
          workspace_id: string;
          project_id: string | null;
          title: string;
          description: string | null;
          status: "todo" | "in_progress" | "blocked" | "done";
          priority: "low" | "medium" | "high";
          assignee_id: string | null;
          due_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          project_id?: string | null;
          title: string;
          description?: string | null;
          status?: "todo" | "in_progress" | "blocked" | "done";
          priority?: "low" | "medium" | "high";
          assignee_id?: string | null;
          due_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          project_id?: string | null;
          title?: string;
          description?: string | null;
          status?: "todo" | "in_progress" | "blocked" | "done";
          priority?: "low" | "medium" | "high";
          assignee_id?: string | null;
          due_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "tasks_project_workspace_fkey",
            columns: ["project_id", "workspace_id"],
            isOneToOne: false,
            referencedRelation: "projects",
            referencedColumns: ["id", "workspace_id"],
          },
          {
            foreignKeyName: "tasks_assignee_id_fkey",
            columns: ["assignee_id"],
            isOneToOne: false,
            referencedRelation: "profiles",
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "tasks_assignee_workspace_fkey",
            columns: ["workspace_id", "assignee_id"],
            isOneToOne: false,
            referencedRelation: "workspace_members",
            referencedColumns: ["workspace_id", "user_id"],
          },
        ];
      };
      statesync_snapshots: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          device_id: string;
          state: Json;
          based_on_snapshot_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          device_id: string;
          state: Json;
          based_on_snapshot_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          device_id?: string;
          state?: Json;
          based_on_snapshot_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "statesync_snapshots_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "statesync_snapshots_user_id_fkey",
            columns: ["user_id"],
            isOneToOne: false,
            referencedRelation: "users",
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "statesync_snapshots_based_on_same_owner_fkey",
            columns: ["based_on_snapshot_id", "workspace_id", "user_id"],
            isOneToOne: false,
            referencedRelation: "statesync_snapshots",
            referencedColumns: ["id", "workspace_id", "user_id"],
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      transfer_workspace_owner: {
        Args: { p_workspace_id: string; p_new_owner_id: string };
        Returns: undefined;
      };
      is_workspace_member: {
        Args: { p_workspace_id: string };
        Returns: boolean;
      };
      is_workspace_admin: {
        Args: { p_workspace_id: string };
        Returns: boolean;
      };
      is_workspace_owner: {
        Args: { p_workspace_id: string };
        Returns: boolean;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

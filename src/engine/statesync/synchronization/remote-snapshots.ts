import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { serializeState } from "../core/state-codec";
import type { StateSyncState } from "../types/state";

export type RemoteSnapshot =
  Database["public"]["Tables"]["statesync_snapshots"]["Row"];

type SnapshotClient = SupabaseClient<Database>;

export async function fetchLatestRemoteSnapshot(
  client: SnapshotClient,
  userId: string,
  workspaceId: string,
): Promise<RemoteSnapshot | null> {
  const { data, error } = await client
    .from("statesync_snapshots")
    .select("*")
    .eq("user_id", userId)
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }
  return data;
}

export async function insertRemoteSnapshot(
  client: SnapshotClient,
  input: {
    workspaceId: string;
    userId: string;
    deviceId: string;
    state: StateSyncState;
    basedOnSnapshotId: string | null;
  },
): Promise<RemoteSnapshot> {
  const { data, error } = await client
    .from("statesync_snapshots")
    .insert({
      workspace_id: input.workspaceId,
      user_id: input.userId,
      device_id: input.deviceId,
      state: serializeState(input.state),
      based_on_snapshot_id: input.basedOnSnapshotId,
    })
    .select("*")
    .single();

  if (error) {
    throw error;
  }
  return data;
}

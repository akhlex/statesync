export function hasRemoteConflict(
  localBaseSnapshotId: string | null,
  latestRemoteSnapshotId: string | null,
  latestRemoteDeviceId: string | null,
  localDeviceId: string,
): boolean {
  return (
    latestRemoteSnapshotId !== null &&
    latestRemoteSnapshotId !== localBaseSnapshotId &&
    latestRemoteDeviceId !== localDeviceId
  );
}

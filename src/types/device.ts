export type ConnectivityStatus = "online" | "offline" | "unknown";

export interface DeviceMetadata {
  deviceId: string;
  label: string;
  platform: string;
  createdAt: string;
  lastSeenAt: string;
  connectivity: ConnectivityStatus;
}

export interface PersistentDeviceIdentity {
  getOrCreate(): Promise<DeviceMetadata>;
  get(): Promise<DeviceMetadata | null>;
  update(update: Partial<DeviceMetadata>): Promise<DeviceMetadata>;
  clear(): Promise<void>;
}

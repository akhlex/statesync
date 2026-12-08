import type { DeviceMetadata, PersistentDeviceIdentity } from "./device";

const STORAGE_KEY = "statesync.device.identity";

function createId(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }

    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const suffix = Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return `device-${suffix}`;
  }

  return `device-${Math.random().toString(36).slice(2)}`;
}

export class LocalStorageDeviceIdentity implements PersistentDeviceIdentity {
  constructor(
    private readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  ) {}

  async getOrCreate(): Promise<DeviceMetadata> {
    const existing = await this.get();
    if (existing) {
      return existing;
    }

    const now = new Date().toISOString();
    const metadata: DeviceMetadata = {
      deviceId: createId(),
      label: "StateSync device",
      platform: typeof navigator === "undefined" ? "unknown" : navigator.platform,
      createdAt: now,
      lastSeenAt: now,
      connectivity: "unknown",
    };

    this.storage.setItem(STORAGE_KEY, JSON.stringify(metadata));
    return metadata;
  }

  async get(): Promise<DeviceMetadata | null> {
    const serialized = this.storage.getItem(STORAGE_KEY);
    if (!serialized) {
      return null;
    }

    return JSON.parse(serialized) as DeviceMetadata;
  }

  async update(update: Partial<DeviceMetadata>): Promise<DeviceMetadata> {
    const existing = await this.getOrCreate();
    const updated: DeviceMetadata = {
      ...existing,
      ...update,
      lastSeenAt: new Date().toISOString(),
    };

    this.storage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  }

  async clear(): Promise<void> {
    this.storage.removeItem(STORAGE_KEY);
  }
}

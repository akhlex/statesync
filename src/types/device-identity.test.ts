import { beforeEach, describe, expect, it } from "vitest";
import { LocalStorageDeviceIdentity } from "./device-identity";

describe("LocalStorageDeviceIdentity", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("creates and persists a stable device identity", async () => {
    const identity = new LocalStorageDeviceIdentity(window.localStorage);

    const first = await identity.getOrCreate();
    const second = await identity.getOrCreate();

    expect(first.deviceId).toBeTruthy();
    expect(second.deviceId).toBe(first.deviceId);
  });

  it("updates metadata without replacing the device id", async () => {
    const identity = new LocalStorageDeviceIdentity(window.localStorage);
    const initial = await identity.getOrCreate();
    const updated = await identity.update({ label: "Laptop" });

    expect(updated.deviceId).toBe(initial.deviceId);
    expect(updated.label).toBe("Laptop");
  });
});

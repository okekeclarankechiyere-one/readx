import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupSharedDeviceSignals, hashInstallToken } from "@/lib/device-signal";

describe("device signal hashing", () => {
  it("stores a stable 64-character pseudonymous hash, not the install token", async () => {
    const token = "readx-device-test-token";
    const first = await hashInstallToken(token);
    const second = await hashInstallToken(token);

    assert.equal(first, "5f865fd1f724b16d747646991582ab3938f29baea6b8a9ebee65335b26bebe7b");
    assert.equal(second, first);
    assert.notEqual(first, token);
  });
});

describe("shared device signal review", () => {
  it("shows a device only when its identifier belongs to multiple distinct users", () => {
    const groups = groupSharedDeviceSignals([
      { user_id: "solo-user", device_hash: "solo-device" },
      { user_id: "shared-user", device_hash: "shared-device" },
      { user_id: "shared-user", device_hash: "shared-device" },
      { user_id: "second-user", device_hash: "shared-device" },
    ]);

    assert.deepEqual(
      groups.map((group) => ({ deviceHash: group.deviceHash, userIds: group.users.map((user) => user.user_id).sort() })),
      [{ deviceHash: "shared-device", userIds: ["second-user", "shared-user"] }],
    );
  });
});
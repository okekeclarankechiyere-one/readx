import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashInstallToken } from "@/lib/device-signal";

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
export async function hashInstallToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function groupSharedDeviceSignals<T extends { user_id: string; device_hash: string }>(signals: T[]) {
  const groups = new Map<string, Map<string, T>>();

  for (const signal of signals) {
    const users = groups.get(signal.device_hash) ?? new Map<string, T>();
    users.set(signal.user_id, signal);
    groups.set(signal.device_hash, users);
  }

  return Array.from(groups, ([deviceHash, users]) => ({ deviceHash, users: Array.from(users.values()) })).filter(
    (group) => group.users.length > 1,
  );
}
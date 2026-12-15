import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { SafeStorage } from "electron";

import { refreshTokenForm } from "./oauth.js";

export function refreshStore(
  profile: string,
  apiOrigin: string,
  safeStorage: SafeStorage,
  platform: NodeJS.Platform,
) {
  const path = join(profile, "oauth-refresh");
  const pending = path + ".tmp";
  const prefix = apiOrigin + "\n";

  function requireEncryption() {
    if (
      !safeStorage.isEncryptionAvailable() ||
      (platform === "linux" &&
        safeStorage.getSelectedStorageBackend() === "basic_text")
    ) {
      throw Object.assign(new Error("Secure storage unavailable"), {
        code: "SECURE_STORAGE_UNAVAILABLE",
      });
    }
  }

  return {
    async read(): Promise<string | null> {
      let encrypted: Buffer;
      try {
        encrypted = await readFile(path);
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "ENOENT"
        )
          return null;
        throw error;
      }
      requireEncryption();
      const value = safeStorage.decryptString(encrypted);
      const token = value.slice(prefix.length);
      return value.startsWith(prefix) && refreshTokenForm.test(token)
        ? token
        : null;
    },
    async write(token: string): Promise<void> {
      requireEncryption();
      try {
        await writeFile(pending, safeStorage.encryptString(prefix + token), {
          mode: 0o600,
        });
        await rename(pending, path);
      } catch (error) {
        await rm(pending, { force: true }).catch(() => undefined);
        throw error;
      }
    },
    async clear(): Promise<void> {
      await rm(path, { force: true });
      await rm(pending, { force: true });
    },
  };
}

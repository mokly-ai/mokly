import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

export interface StoredRepository {
  folder: string;
  configPath: string;
}

interface RepositoryFiles {
  read(path: string): Promise<string>;
  write(path: string, text: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
}

export function missingFile(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  );
}

function isRepository(value: unknown): value is StoredRepository {
  return (
    typeof value === "object" &&
    value !== null &&
    "folder" in value &&
    typeof value.folder === "string" &&
    isAbsolute(value.folder) &&
    !value.folder.includes("\0") &&
    "configPath" in value &&
    typeof value.configPath === "string" &&
    !value.configPath.includes("\0") &&
    value.configPath.split("/").every((part) => !["", ".", ".."].includes(part))
  );
}

/** Store one configuration per repository, in the order of adding. */
export function createRepositoryStore(
  profile: string,
  files: RepositoryFiles,
  warn: (error: unknown) => void,
) {
  const path = join(profile, "repositories.json");
  const pending = path + ".tmp";
  let queue = Promise.resolve();

  async function read(): Promise<StoredRepository[]> {
    let text: string;
    try {
      text = await files.read(path);
    } catch (error) {
      if (missingFile(error)) return [];
      throw error;
    }
    try {
      const value: unknown = JSON.parse(text);
      if (Array.isArray(value) && value.every(isRepository)) {
        if (new Set(value.map(({ folder }) => folder)).size === value.length)
          return value;
      }
    } catch {
      // The next save replaces unreadable contents.
    }
    warn({ code: "REPOSITORY_STORE_DAMAGED" });
    return [];
  }

  return {
    list: () => queue.then(read),
    add(repository: StoredRepository): Promise<StoredRepository> {
      const save = queue.then(async () => {
        const repositories = await read();
        const existing = repositories.find(
          (item) => item.folder === repository.folder,
        );
        if (existing) return existing;
        try {
          await files.write(
            pending,
            JSON.stringify([...repositories, repository]),
          );
          await files.rename(pending, path);
        } catch (error) {
          await files.remove(pending).catch(warn);
          throw error;
        }
        return repository;
      });
      queue = save.then(
        () => undefined,
        () => undefined,
      );
      return save;
    },
  };
}

export function systemRepositoryStore(
  profile: string,
  warn: (error: unknown) => void,
) {
  return createRepositoryStore(
    profile,
    {
      read: (path) => readFile(path, "utf8"),
      write: async (path, text) => {
        await mkdir(profile, { recursive: true });
        await writeFile(path, text, { mode: 0o600 });
      },
      rename,
      remove: (path) => rm(path, { force: true }),
    },
    warn,
  );
}

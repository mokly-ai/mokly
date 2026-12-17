import { basename } from "node:path";

import type {
  Checkout,
  CheckoutTarget,
  createGitReader,
} from "./git-reader.js";
import type {
  createRepositoryStore,
  StoredRepository,
} from "./repository-store.js";

export interface Repository extends StoredRepository {
  name: string;
  checkouts: Checkout[];
}

interface LocalRepositoryDependencies {
  store: ReturnType<typeof createRepositoryStore>;
  git: ReturnType<typeof createGitReader>;
  warn(error: unknown): void;
}

export function createLocalRepositories({
  store,
  git,
  warn,
}: LocalRepositoryDependencies) {
  async function view(repository: StoredRepository): Promise<Repository> {
    const checkouts = await git
      .checkouts(repository)
      .catch((error: unknown) => {
        warn(error);
        return [];
      });
    return { ...repository, name: basename(repository.folder), checkouts };
  }

  const list = async () => Promise.all((await store.list()).map(view));

  return {
    list,
    async hasFolder(folder: string) {
      return (await store.list()).some(
        (repository) => repository.folder === folder,
      );
    },
    readFolder: git.readFolder,
    origin: git.origin,
    add: async (repository: StoredRepository) =>
      view(await store.add(repository)),
    async checkout(id: string): Promise<CheckoutTarget | null> {
      for (const repository of await list()) {
        const checkout = repository.checkouts.find((item) => item.id === id);
        if (checkout) return { ...checkout, configPath: repository.configPath };
      }
      return null;
    },
  };
}

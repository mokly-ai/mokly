export function moklyCacheEnvironment(directory: string): NodeJS.ProcessEnv;

export function createMoklyCache(explicit?: NodeJS.ProcessEnv): {
  env: NodeJS.ProcessEnv;
  cleanup: () => void;
};

export function withMoklyCache<T>(
  run: (env: NodeJS.ProcessEnv) => T,
): Promise<Awaited<T>>;

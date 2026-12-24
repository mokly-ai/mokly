import type { ConfigEnv } from "vite";

export const viteSetupEnvironment = {
  command: "serve",
  mode: "development",
  isSsrBuild: false,
  isPreview: false,
} satisfies ConfigEnv;

export async function withViteRequestEnvironment<T>(
  run: () => Promise<T>,
): Promise<T> {
  const inherited = process.env.NODE_ENV;
  process.env.NODE_ENV ??= viteSetupEnvironment.mode;
  try {
    return await run();
  } finally {
    if (inherited === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = inherited;
  }
}

export function restoreEnvironment(
  snapshot: NodeJS.ProcessEnv,
  target = process.env,
): void {
  for (const name of Object.keys(target))
    if (!Object.hasOwn(snapshot, name)) delete target[name];
  Object.assign(target, snapshot);
}

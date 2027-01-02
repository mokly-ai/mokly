import { setTimeout as delay } from "node:timers/promises";

/** How long and how often the process must be idle before it ends itself. */
const checks = 5;
const interval = 100;

/**
 * End the process when only message ports keep it alive. A library can leave
 * such a port open, for example to its module hooks, and the process would
 * then wait for the kill of the pool. Work that the consumer still runs, such
 * as a file write, a timer, or a child process, keeps the process, and a
 * process that nothing keeps ends before this does. Node does not report work
 * in a worker thread or in its thread pool, which an open port then does not
 * protect. `own` names the resources
 * of the sidecar's own streams, and `drain` waits until they are written.
 */
export async function endIdleProcess(
  own: readonly string[],
  drain: () => Promise<unknown>,
): Promise<void> {
  for (let idle = 0; idle < checks; idle = onlyPorts(own) ? idle + 1 : 0)
    await delay(interval, undefined, { ref: false });
  await drain();
  process.exit();
}

function onlyPorts(own: readonly string[]): boolean {
  const left = [...own];
  const others = process.getActiveResourcesInfo().filter((resource) => {
    const index = left.indexOf(resource);
    if (index !== -1) left.splice(index, 1);
    return index === -1;
  });
  return (
    others.length > 0 && others.every((resource) => resource === "MessagePort")
  );
}

/** Wait until a stream has written everything before this call. */
export function drained(write: NodeJS.WriteStream["write"]): Promise<void> {
  return new Promise((resolve) => write("", () => resolve()));
}

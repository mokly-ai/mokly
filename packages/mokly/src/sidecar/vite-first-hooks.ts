import nodeModule from "node:module";
import type { ModuleHooks, RegisterHooksOptions } from "node:module";

const register = nodeModule.registerHooks;
let first: RegisterHooksOptions | undefined;
let placed: ModuleHooks | undefined;

/**
 * Put `hooks` before the hooks of the project, because Node runs the newest hook first. They go
 * there again after each hook that the project registers. The project can remove that hook again
 * after one import, before any other code of Mokly runs.
 */
export function placeFirst(hooks: RegisterHooksOptions): void {
  if (!first) {
    nodeModule.registerHooks = (options) => {
      const registered = register(options);
      place();
      return registered;
    };
    nodeModule.syncBuiltinESMExports();
  }
  first = hooks;
  place();
}

function place(): void {
  placed?.deregister();
  placed = register(first!);
}

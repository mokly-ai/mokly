import { createRequire, registerHooks } from "node:module";

/** Whether Node itself runs the module hooks for `require.resolve`, which some releases do. */
export const nodeRunsHooks = ((runs = false) => {
  const probe = registerHooks({
    resolve(specifier, context, next) {
      runs = true;
      return next(specifier, context);
    },
  });
  createRequire(import.meta.url).resolve("react");
  probe.deregister();
  return runs;
})();

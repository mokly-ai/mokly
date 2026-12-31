const options = [...process.execArgv, process.env.NODE_OPTIONS ?? ""];

export const asynchronousLoader = options.some((value) =>
  /--(?:experimental-)?loader(?:=|\s|$)/.test(value),
);

export const preloadedCode = options.some((value) =>
  /--(?:import|loader|experimental-loader|require)|(?:^|[\s"'])-r/.test(value),
);

// The first release of each line that accepts a null CommonJS source from an
// asynchronous loader. See nodejs/node#57327. The same releases also run the
// resolve hooks before an imported CommonJS module looks up its packages.
const fixed: Record<number, [minor: number, patch: number]> = {
  22: [22, 3],
  24: [11, 1],
  25: [1, 0],
};
const [major = 0, minor = 0, patch = 0] = process.versions.node
  .split(".")
  .map(Number);
const [fixedMinor, fixedPatch] = fixed[major] ?? [0, 0];
export const mixedLoadHooksSupported =
  minor > fixedMinor || (minor === fixedMinor && patch >= fixedPatch);

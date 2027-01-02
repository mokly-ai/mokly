/**
 * A module can create a file that must not exist yet, such as a lock. The trial removes such a file at
 * its end, so that the process that renders can create it.
 */
import fs from "node:fs";
import promises from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

type Method = (this: unknown, ...args: unknown[]) => unknown;

const { existsSync, unlinkSync } = fs;
const created = new Set<string>();

/** Remove each file that this thread creates from now on with an exclusive flag, when it ends. */
export function removeCreated(): void {
  for (const target of [fs, promises]) {
    for (const name of ["open", "openSync"])
      follow(target, name, (args) => args[1]);
    for (const name of ["writeFile", "writeFileSync"])
      follow(
        target,
        name,
        (args) => (args[2] as { flag?: unknown } | null | undefined)?.flag,
      );
  }
  process.on("exit", () => {
    for (const file of created)
      try {
        unlinkSync(file);
      } catch {
        // The module removed the file itself.
      }
  });
}

/** Note the file of a method when it does not exist yet. */
function follow(
  target: object,
  name: string,
  flag: (args: unknown[]) => unknown,
): void {
  const native: unknown = Reflect.get(target, name);
  if (typeof native !== "function") return;
  Reflect.set(
    target,
    name,
    new Proxy(native as Method, {
      apply(method, self, args: unknown[]) {
        const [file] = args;
        if (exclusive(flag(args)) && typeof file !== "number") {
          const place = path.resolve(
            file instanceof URL ? fileURLToPath(file) : String(file),
          );
          if (!existsSync(place)) created.add(place);
        }
        return Reflect.apply(method, self, args);
      },
    }),
  );
}

function exclusive(flag: unknown): boolean {
  return typeof flag === "number"
    ? (flag & fs.constants.O_EXCL) !== 0
    : typeof flag === "string" && flag.includes("x");
}

import assert from "node:assert/strict";
import test from "node:test";

import { inspectNativeTls } from "../scripts/release/native_tls.mjs";

/** The annotation that inspection prints for a library outside the set. */
const warning = (library: string, system: string) =>
  `::warning::native binary needs ${library}, outside the ${system} platform set; check that every supported machine has it`;

/** Inspects a binary with fixed tool output and collects its warnings. */
async function inspectWithWarnings(
  os: string,
  stdout: (file: string, args: string[]) => string,
) {
  const warnings: string[] = [];
  const output = await inspectNativeTls(
    "/bin/mokly",
    os,
    async (file, args) => ({ stdout: stdout(file, args), stderr: "" }),
    (line) => warnings.push(line),
  );
  return { output, warnings };
}

const readelfDynamic = (libraries: string[]) =>
  [
    "",
    "Dynamic section at offset 0x2b70cb0 contains 30 entries:",
    "  Tag        Type                         Name/Value",
    ...libraries.map(
      (library) =>
        ` 0x0000000000000001 (NEEDED)             Shared library: [${library}]`,
    ),
    " 0x000000000000001e (FLAGS)              BIND_NOW",
    "",
  ].join("\n");

test("Linux inspection warns once for each needed library outside the platform set and still resolves", async () => {
  const inspect = (dynamic: string) =>
    inspectWithWarnings("linux", (_file, args) =>
      args[0] === "-d" ? dynamic : "GLIBC_2.2.5 GLIBC_2.28",
    );
  // The libraries of the x64 and arm64 binaries of release 0.26.0, and the
  // GCC runtime.
  const released = readelfDynamic([
    "libm.so.6",
    "libpthread.so.0",
    "libc.so.6",
    "libdl.so.2",
    "ld-linux-x86-64.so.2",
    "ld-linux-aarch64.so.1",
    "libgcc_s.so.1",
  ]);
  assert.deepEqual((await inspect(released)).warnings, []);
  const dynamic = readelfDynamic(["libz.so.1", "libgcc_s.so.1", "libc.so.6"]);
  // Inspection resolves: a library outside the set never fails the release.
  const extra = await inspect(dynamic);
  assert.deepEqual(extra.warnings, [warning("libz.so.1", "Linux")]);
  assert.equal(
    extra.output,
    `Highest GLIBC version: 2.28\n${dynamic}\nGLIBC_2.2.5 GLIBC_2.28`,
  );
});

const otoolLibraries = (libraries: string[]) =>
  [
    "/bin/mokly:",
    ...libraries.map(
      (library) =>
        `\t${library} (compatibility version 1.0.0, current version 1.0.0)`,
    ),
    "",
  ].join("\n");

const macosHeaders =
  "Load command 10\n      cmd LC_BUILD_VERSION\n  cmdsize 32\n platform 1\n    minos 11.0\n      sdk 26.5\n";

test("macOS inspection warns once for each library outside the system directories and still resolves", async () => {
  const inspect = (libraries: string) =>
    inspectWithWarnings("darwin", (_file, args) =>
      args[0] === "-L" ? libraries : macosHeaders,
    );
  // The libraries of both macOS binaries of release 0.26.0.
  const system = [
    "/System/Library/Frameworks/CoreServices.framework/Versions/A/CoreServices",
    "/System/Library/Frameworks/Security.framework/Versions/A/Security",
    "/System/Library/Frameworks/IOKit.framework/Versions/A/IOKit",
    "/System/Library/Frameworks/CoreFoundation.framework/Versions/A/CoreFoundation",
    "/usr/lib/libiconv.2.dylib",
    "/usr/lib/libSystem.B.dylib",
  ];
  assert.deepEqual((await inspect(otoolLibraries(system))).warnings, []);
  const libraries = otoolLibraries([
    "@rpath/libgit2.1.9.dylib",
    ...system,
    "/usr/local/opt/zlib/lib/libz.1.dylib",
  ]);
  const extra = await inspect(libraries);
  assert.deepEqual(extra.warnings, [
    warning("@rpath/libgit2.1.9.dylib", "macOS"),
    warning("/usr/local/opt/zlib/lib/libz.1.dylib", "macOS"),
  ]);
  assert.equal(
    extra.output,
    `macOS minos: 11.0\n${libraries}\n${macosHeaders}`,
  );
});

const dumpbinDependents = (dlls: string[]) =>
  [
    "Dump of file C:\\bin\\mokly.exe",
    "",
    "  Image has the following dependencies:",
    "",
    ...dlls.map((dll) => `    ${dll}`),
    "",
    "  Summary",
    "",
  ].join("\r\n");

test("Windows inspection warns once for each DLL outside the reviewed list, in any letter case, and still resolves", async () => {
  const inspect = (dependents: string) =>
    inspectWithWarnings("win32", (file) =>
      file === "powershell" ? "dumpbin.exe" : dependents,
    );
  // The imports of the release 0.26.0 binary, in the letter case of dumpbin.
  const released = dumpbinDependents([
    "bcryptprimitives.dll",
    "kernel32.dll",
    "api-ms-win-core-synch-l1-2-0.dll",
    "ntdll.dll",
    "shell32.dll",
    "pdh.dll",
    "powrprof.dll",
    "advapi32.dll",
    "psapi.dll",
    "combase.dll",
    "oleaut32.dll",
    "ws2_32.dll",
    "crypt32.dll",
    "ADVAPI32.dll",
    "KERNEL32.dll",
    "USER32.dll",
  ]);
  assert.deepEqual((await inspect(released)).warnings, []);
  const dependents = dumpbinDependents([
    "KERNEL32.dll",
    "zlib1.dll",
    "bcrypt.dll",
    "ZLIB1.dll",
  ]);
  const extra = await inspect(dependents);
  assert.deepEqual(extra.warnings, [warning("zlib1.dll", "Windows")]);
  assert.equal(
    extra.output,
    `DLL imports: KERNEL32.dll, zlib1.dll, bcrypt.dll, ZLIB1.dll\n${dependents}`,
  );
});

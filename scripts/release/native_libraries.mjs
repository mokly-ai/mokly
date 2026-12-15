/**
 * The platform set of each operating system: the shared libraries that every
 * supported machine of that system has. A library outside the set never fails
 * a release. Inspection prints a warning for it, so that the release agent
 * checks that every supported machine has it.
 */

/**
 * glibc at the 2.28 floor, the GCC runtime, and the loaders of both Linux
 * targets. Some distributions do not install libnsl.so.1 or libcrypt.so.1,
 * so they stay outside the set.
 */
const LINUX_LIBRARIES = new Set([
  "libc.so.6",
  "libm.so.6",
  "libpthread.so.0",
  "libdl.so.2",
  "librt.so.1",
  "libutil.so.1",
  "libresolv.so.2",
  "libanl.so.1",
  "libgcc_s.so.1",
  "ld-linux-x86-64.so.2",
  "ld-linux-aarch64.so.1",
]);

/** macOS ships its system libraries and frameworks under these directories. */
const MACOS_DIRECTORIES = ["/usr/lib/", "/System/Library/"];

/**
 * Reviewed system DLLs in lower case: the imports of the 0.26.0 release
 * binary, bcrypt.dll, and userenv.dll, which every supported Windows has.
 */
const WINDOWS_LIBRARIES = new Set([
  "advapi32.dll",
  "api-ms-win-core-synch-l1-2-0.dll",
  "bcrypt.dll",
  "bcryptprimitives.dll",
  "combase.dll",
  "crypt32.dll",
  "kernel32.dll",
  "ntdll.dll",
  "oleaut32.dll",
  "pdh.dll",
  "powrprof.dll",
  "psapi.dll",
  "shell32.dll",
  "user32.dll",
  "userenv.dll",
  "ws2_32.dll",
]);

/**
 * For each operating system: its name in a warning, the key that identifies a
 * library, and whether a key is in the platform set. Windows compares DLL
 * names without letter case, and dumpbin can list one DLL in two letter cases.
 */
const PLATFORMS = {
  linux: {
    name: "Linux",
    key: (library) => library,
    includes: (key) => LINUX_LIBRARIES.has(key),
  },
  darwin: {
    name: "macOS",
    key: (library) => library,
    includes: (key) =>
      MACOS_DIRECTORIES.some((directory) => key.startsWith(directory)),
  },
  win32: {
    name: "Windows",
    key: (library) => library.toLowerCase(),
    includes: (key) => WINDOWS_LIBRARIES.has(key),
  },
};

/** The `NEEDED` entries of `readelf -d` output, in order. */
export function readelfLibraries(output) {
  return [
    ...output.matchAll(/\(NEEDED\)[ \t]+Shared library: \[([^\]\r\n]+)\]/g),
  ].map((match) => match[1]);
}

/**
 * The library paths of `otool -L` output, in order. The first line holds the
 * binary path. Each library line is indented and ends with its versions.
 */
export function otoolLibraries(output) {
  return [
    ...output.matchAll(
      /^[ \t]+(.+?) \(compatibility version [^)\r\n]*\)[ \t]*$/gm,
    ),
  ].map((match) => match[1]);
}

/**
 * One GitHub Actions warning line for each library outside the platform set
 * of `os`, once for each library, in the order of `libraries`.
 */
export function platformSetWarnings(os, libraries) {
  const { name, key, includes } = PLATFORMS[os];
  const seen = new Set();
  const warnings = [];
  for (const library of libraries) {
    const id = key(library);
    if (includes(id) || seen.has(id)) continue;
    seen.add(id);
    warnings.push(
      `::warning::native binary needs ${library}, outside the ${name} platform set; check that every supported machine has it`,
    );
  }
  return warnings;
}

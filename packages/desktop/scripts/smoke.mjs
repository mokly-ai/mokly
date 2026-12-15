import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const playwright = "../../node_modules/.bin/playwright";
// Further arguments, such as `--config`, go to `playwright test`.
const test = ["test", ...process.argv.slice(2)];

// On Linux the shell saves its login through the Secret Service. The smoke
// test runs in its own D-Bus session with a new keyring that it unlocks with
// a throwaway password, so it needs no desktop keyring and never touches the
// user's own. The keyring daemon ends with the session.
const linuxSession = [
  `eval "$(printf 'mokly-smoke\\n' | gnome-keyring-daemon --unlock --components=secrets)"`,
  "export GNOME_KEYRING_CONTROL",
  `xvfb-run -a -s "-screen 0 1920x1080x24" "$0" "$@"`,
].join(" && ");

function run() {
  if (process.platform !== "linux")
    return spawnSync(playwright, test, { stdio: "inherit" });
  const keyring = mkdtempSync(join(tmpdir(), "mokly-desktop-keyring-"));
  try {
    return spawnSync(
      "dbus-run-session",
      ["--", "sh", "-c", linuxSession, playwright, ...test],
      { stdio: "inherit", env: { ...process.env, XDG_DATA_HOME: keyring } },
    );
  } finally {
    rmSync(keyring, { recursive: true, force: true });
  }
}

const result = run();
if (result.error) throw result.error;
process.exit(result.status ?? 1);

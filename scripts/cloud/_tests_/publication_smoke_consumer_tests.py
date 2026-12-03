"""Published consumers install npm latest without resolving the workspace."""

import contextlib
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import publication_smoke_consumer as consumer


class ConsumerInstallationTests(unittest.TestCase):
    def install(self, workspace, mutate=lambda _package, _shim: None, now=None, lookup=None, floor=None):
        release = json.dumps({
            "version": "9.8.7",
            "time": {"9.8.6": "2026-01-01T00:00:00.000Z", "9.8.7": "2026-02-03T04:05:06.789Z"},
        })

        def npm(command, **_options):
            if command[:2] == ["npm", "view"]:
                return subprocess.CompletedProcess(command, 0, release if lookup is None else lookup, "")
            prefix = Path(command[command.index("--prefix") + 1])
            package = prefix / "node_modules/@mokly/mokly"
            shim = package / "bin/mokly.mjs"
            shim.parent.mkdir(parents=True)
            shim.write_text("#!/usr/bin/env node\n")
            (package / "package.json").write_text(json.dumps({
                "name": "@mokly/mokly", "version": "9.8.7", "bin": {"mokly": "./bin/mokly.mjs"},
            }))
            mutate(package, shim)
            return subprocess.CompletedProcess(command, 0, "", "")

        with patch("subprocess.run", side_effect=npm) as run:
            installed = consumer.install_published_cli(
                workspace, now or datetime(2026, 2, 3, 4, 30, tzinfo=timezone.utc), floor)
        return installed, run

    def test_latest_install_has_its_own_prefix_resolves_as_of_its_release_and_records_the_version(self):
        with tempfile.TemporaryDirectory() as directory:
            workspace = Path(directory)
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                installed, run = self.install(workspace)
            self.assertEqual(installed.version, "9.8.7")
            self.assertNotEqual(installed.installation, workspace)
            commands = [call.args[0] for call in run.call_args_list]
            self.assertEqual([command[:2] for command in commands], [["npm", "view"], ["npm", "install"]])
            self.assertEqual(commands[0], [
                "npm", "view", "--registry=https://registry.npmjs.org", "--json",
                "@mokly/mokly@latest", "version", "time",
            ])
            command = commands[1]
            self.assertEqual(command[command.index("--prefix") + 1], str(installed.installation))
            self.assertIn("@mokly/mokly@9.8.7", command)
            self.assertIn("--before=2026-02-03T04:05:06.789Z", command)
            self.assertIn("--workspaces=false", command)
            self.assertEqual(run.call_args.kwargs["cwd"], installed.installation)
            self.assertTrue(installed.executable.is_relative_to(installed.installation))
            self.assertFalse(installed.executable.is_symlink())
            self.assertEqual(output.getvalue(), "Published CLI installed: @mokly/mokly@9.8.7\n")

    def test_an_older_release_admits_dependencies_published_until_an_hour_ago(self):
        with tempfile.TemporaryDirectory() as directory, contextlib.redirect_stdout(io.StringIO()):
            _, run = self.install(Path(directory), now=datetime(2026, 5, 6, 7, 8, 9, 10_000, tzinfo=timezone.utc))
        self.assertIn("--before=2026-05-06T06:08:09.010Z", run.call_args.args[0])

    def test_a_lookup_without_the_release_time_names_the_npm_answer(self):
        for answer in ["", "[]", json.dumps({"version": "9.8.7", "time": {}})]:
            with self.subTest(answer=answer), tempfile.TemporaryDirectory() as directory:
                with self.assertRaisesRegex(AssertionError, "^Published CLI lookup returned no publish time:\n") as raised:
                    self.install(Path(directory), lookup=answer)
                self.assertIn("stdout:\n" + answer, str(raised.exception))

    def test_linked_packages_and_executables_or_paths_outside_the_prefix_are_rejected(self):
        def package_link(package, _shim):
            target = package.with_name("real-package")
            package.rename(target)
            package.symlink_to(target, target_is_directory=True)

        def executable_link(_package, shim):
            target = shim.with_name("real-shim.mjs")
            shim.rename(target)
            shim.symlink_to(target)

        def outside_package(package, _shim):
            target = package.parents[3] / "outside-package"
            package.rename(target)
            package.parent.rename(package.parent.with_name("original-scope"))
            package.parent.symlink_to(target.parent, target_is_directory=True)
            target.rename(target.parent / "mokly")

        def outside_executable(package, _shim):
            target = package.parents[3] / "outside-shim.mjs"
            target.write_text("#!/usr/bin/env node\n")
            metadata = json.loads((package / "package.json").read_text())
            metadata["bin"]["mokly"] = str(target)
            (package / "package.json").write_text(json.dumps(metadata))

        for mutate in [package_link, executable_link, outside_package, outside_executable]:
            with self.subTest(case=mutate.__name__), tempfile.TemporaryDirectory() as directory:
                with self.assertRaisesRegex(AssertionError, "^Published CLI is linked or outside its isolated installation$"):
                    self.install(Path(directory), mutate)
    def test_latest_below_the_floor_installs_nothing_and_at_the_floor_installs_it(self):
        for floor, installs in [("9.9.0", False), ("9.8.7", True), ("9.8.6", True)]:
            with self.subTest(floor=floor), tempfile.TemporaryDirectory() as directory:
                with contextlib.redirect_stdout(io.StringIO()):
                    installed, run = self.install(Path(directory), floor=floor)
                commands = [call.args[0][:2] for call in run.call_args_list]
                if installs:
                    self.assertEqual(installed.version, "9.8.7")
                    self.assertEqual(commands, [["npm", "view"], ["npm", "install"]])
                else:
                    self.assertIsNone(installed)
                    self.assertEqual(commands, [["npm", "view"]])

    def test_the_floor_and_the_workspace_cli_come_from_the_repository(self):
        root = Path(__file__).resolve().parents[3]
        self.assertRegex(consumer.minimum_cli_version(root), r"^\d+\.\d+\.\d+$")
        with contextlib.redirect_stdout(io.StringIO()):
            cli = consumer.workspace_cli(root)
        self.assertEqual(cli.installation, root)
        self.assertTrue(cli.executable.is_file())
        self.assertEqual(
            cli.version, json.loads((root / "packages/mokly/package.json").read_bytes())["version"])


if __name__ == "__main__":
    unittest.main()

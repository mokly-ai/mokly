"""Image smoke reads every requested app archive, and a failed check stops it."""

import contextlib
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest import mock

from support import load


class AppCheckFailed(Exception):
    pass


def write_archive(path, label, manifest=True):
    """Write a docker-format archive whose image config carries a label."""
    config = {"config": {"User": "65532:65532", "StopSignal": "SIGINT", "Labels": {"image": label}}}
    entries = {
        "config.json": json.dumps(config).encode(),
        "manifest.json": json.dumps([{"Config": "config.json"}] if manifest else []).encode(),
    }
    with tarfile.open(path, "w") as archive:
        for name, data in entries.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))


def label(config):
    return config["Labels"]["image"]


class ImageArchiveTests(unittest.TestCase):
    def setUp(self):
        self.smoke = load("smoke-images")
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.images = Path(temporary.name)
        for name in ("mkc-api", "mkc-catalogue-server", "app"):
            write_archive(self.images / (name + ".tar"), name)
        self.preview = self.images / "app-main-preview.tar"
        self.production = self.images / "app-production.tar"
        write_archive(self.preview, "app-main-preview")
        self.smoked = []
        self.output = io.StringIO()

    def run_smoke(self, argv, failing=None):
        def app_smoke(root, config, directory):
            self.smoked.append(label(config))
            if label(config) == failing:
                raise AppCheckFailed(failing)

        with mock.patch.dict(os.environ, {"MKC_TEST_DATABASE_URL": "postgres://unused"}), \
                mock.patch.object(self.smoke, "IMAGES", self.images), \
                mock.patch.object(self.smoke, "rust_smoke") as rust_smoke, \
                mock.patch.object(self.smoke, "app_smoke", side_effect=app_smoke), \
                mock.patch.object(self.smoke, "command"), contextlib.redirect_stdout(self.output):
            try:
                self.smoke.main(argv)
            finally:
                _, api_config, _, catalogue_config, _ = rust_smoke.call_args.args
                self.assertEqual([label(api_config), label(catalogue_config)], ["mkc-api", "mkc-catalogue-server"])

    def test_without_options_runs_the_manual_app_archive(self):
        self.run_smoke([])
        self.assertEqual(self.smoked, ["app"])

    def test_runs_every_app_archive_and_a_failed_check_stops_the_smoke(self):
        write_archive(self.production, "app-production")
        with self.assertRaises(AppCheckFailed):
            self.run_smoke(["--app-archive", str(self.preview), str(self.production)], failing="app-production")
        self.assertEqual(self.smoked, ["app-main-preview", "app-production"])

    def test_names_a_broken_app_archive_before_its_error(self):
        write_archive(self.production, "app-production", manifest=False)
        with self.assertRaises(IndexError):
            self.run_smoke(["--app-archive", str(self.preview), "--app-archive", str(self.production)])
        self.assertEqual(self.smoked, ["app-main-preview"])
        self.assertEqual(self.output.getvalue().splitlines()[-1], "RUN app image " + str(self.production))


if __name__ == "__main__":
    unittest.main()

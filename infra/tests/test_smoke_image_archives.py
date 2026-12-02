"""Image smoke runs the files of every requested app archive, and a failed check stops it."""

import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import tarfile
import tempfile
import unittest
from unittest import mock

from support import load

MARKER = "image-label"


class AppCheckFailed(Exception):
    pass


def add(archive, name, data):
    info = tarfile.TarInfo(name)
    info.size = len(data)
    archive.addfile(info, io.BytesIO(data))


def write_archive(path, label, manifest=True):
    """Write a docker-format archive whose config and only file both carry the label."""
    layer = io.BytesIO()
    with tarfile.open(fileobj=layer, mode="w") as files:
        add(files, MARKER, label.encode())
    config = {"architecture": "amd64", "os": "linux",
              "config": {"User": "65532:65532", "StopSignal": "SIGINT", "Labels": {"image": label}},
              "rootfs": {"type": "layers", "diff_ids": ["sha256:" + hashlib.sha256(layer.getvalue()).hexdigest()]}}
    with tarfile.open(path, "w") as archive:
        add(archive, "config.json", json.dumps(config).encode())
        add(archive, "layer.tar", layer.getvalue())
        add(archive, "manifest.json", json.dumps(
            [{"Config": "config.json", "RepoTags": None, "Layers": ["layer.tar"]}] if manifest else []).encode())


def image(root, config):
    """Name an unpacked image by its config label and by the file in its root."""
    return config["Labels"]["image"], (root / MARKER).read_text()


@unittest.skipUnless(shutil.which("crane"), "crane unavailable; install it with infra/scripts/install-build-tools.sh")
class ImageArchiveTests(unittest.TestCase):
    def setUp(self):
        self.smoke = load("smoke-images")
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.images = self.root / "images"
        self.images.mkdir()
        for name in ("mkc-api", "mkc-catalogue-server", "app"):
            write_archive(self.images / (name + ".tar"), name)
        self.preview = self.images / "app-main-preview.tar"
        self.production = self.images / "app-production.tar"
        write_archive(self.preview, "app-main-preview")
        self.services = None
        self.smoked = []
        self.output = io.StringIO()

    def run_smoke(self, argv, failing=None):
        def rust_smoke(api_root, api_config, catalogue_root, catalogue_config, directory):
            self.services = [image(api_root, api_config), image(catalogue_root, catalogue_config)]

        def app_smoke(root, config, directory):
            self.smoked.append(image(root, config))
            if image(root, config)[0] == failing:
                raise AppCheckFailed(failing)

        real_command = self.smoke.command

        def command(args, **options):
            # Run crane and tar for real; only the privileged cleanup is skipped.
            return None if args[0] == "sudo" else real_command(args, **options)

        with mock.patch.dict(os.environ, {"MKC_TEST_DATABASE_URL": "postgres://unused"}), \
                mock.patch.object(self.smoke, "ROOT", self.root), \
                mock.patch.object(self.smoke, "IMAGES", self.images), \
                mock.patch.object(self.smoke, "rust_smoke", side_effect=rust_smoke), \
                mock.patch.object(self.smoke, "app_smoke", side_effect=app_smoke), \
                mock.patch.object(self.smoke, "command", side_effect=command), \
                contextlib.redirect_stdout(self.output):
            try:
                self.smoke.main(argv)
            finally:
                self.assertEqual(self.services, [("mkc-api", "mkc-api"), ("mkc-catalogue-server", "mkc-catalogue-server")])

    def test_without_options_runs_the_manual_app_archive(self):
        self.run_smoke([])
        self.assertEqual(self.smoked, [("app", "app")])

    def test_runs_the_files_of_every_app_archive_and_a_failed_check_stops_the_smoke(self):
        write_archive(self.production, "app-production")
        with self.assertRaises(AppCheckFailed):
            self.run_smoke(["--app-archive", str(self.preview), str(self.production)], failing="app-production")
        self.assertEqual(self.smoked, [("app-main-preview", "app-main-preview"), ("app-production", "app-production")])

    def test_names_a_broken_app_archive_before_its_error(self):
        write_archive(self.production, "app-production", manifest=False)
        with self.assertRaises(IndexError):
            self.run_smoke(["--app-archive", str(self.preview), "--app-archive", str(self.production)])
        self.assertEqual(self.smoked, [("app-main-preview", "app-main-preview")])
        self.assertEqual(self.output.getvalue().splitlines()[-1], "RUN app image " + str(self.production))


if __name__ == "__main__":
    unittest.main()

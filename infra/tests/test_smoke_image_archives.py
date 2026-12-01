"""Image smoke runs the API, catalogue server and every requested app archive."""

import contextlib
import io
import os
from pathlib import Path
import unittest
from unittest import mock

from support import ROOT, load

IMAGES = ROOT / ".context/images"


class ImageArchiveTests(unittest.TestCase):
    def run_smoke(self, argv):
        smoke = load("smoke-images")
        unpacked, smoked = [], []

        def unpack(archive, directory, name):
            unpacked.append(archive)
            return directory / name, {"archive": archive}

        def app_smoke(root, config, directory):
            smoked.append(config["archive"])

        with mock.patch.dict(os.environ, {"MKC_TEST_DATABASE_URL": "postgres://unused"}), \
                mock.patch.object(smoke, "unpack", side_effect=unpack), \
                mock.patch.object(smoke, "rust_smoke") as rust_smoke, \
                mock.patch.object(smoke, "app_smoke", side_effect=app_smoke), \
                mock.patch.object(smoke, "command"), contextlib.redirect_stdout(io.StringIO()):
            smoke.main(argv)
        rust_smoke.assert_called_once()
        return unpacked, smoked

    def test_without_options_runs_the_manual_app_archive(self):
        unpacked, smoked = self.run_smoke([])
        self.assertEqual(unpacked, [IMAGES / "mkc-api.tar", IMAGES / "mkc-catalogue-server.tar", IMAGES / "app.tar"])
        self.assertEqual(smoked, [IMAGES / "app.tar"])

    def test_runs_each_app_archive_option_in_order(self):
        production = ROOT / "source/.context/images/app-production.tar"
        unpacked, smoked = self.run_smoke(["--app-archive", "app-main-preview.tar", "--app-archive", str(production)])
        apps = [Path.cwd() / "app-main-preview.tar", production]
        self.assertEqual(unpacked, [IMAGES / "mkc-api.tar", IMAGES / "mkc-catalogue-server.tar", *apps])
        self.assertEqual(smoked, apps)


if __name__ == "__main__":
    unittest.main()

"""Raw stream checks separate only operation-specific values."""

import unittest

import support
from catalogue_recording_streams import recording_matches


def stdout(root, cache="a", result=b"Published Mokly catalogue. 18 files uploaded, 0 unchanged.\n"):
    return (f"Mokly publish build: {root}/tmp/mokly-publish-Abc123/site\n"
            f"Mokly cache: {root}/cache/mokly/{cache * 64}\n").encode() + result


TIMING = b'[mokly:timing] {"schemaVersion":1,"session":"publish-123","pid":123,"role":"core","stage":"publish","id":1,"event":"start","elapsedMs":0}\n'

PROGRESS = (
    "Loading configuration…\n"
    "Loading configuration (105ms)\n"
    "Rendering catalogue…\n"
    "Rendering catalogue · 2 of 4 documents\n"
    "Rendering catalogue (10.4s)\n"
    "Comparing with origin/main…\n"
    "Comparing with origin/main · reading base catalogue\n"
    "Comparing with origin/main · extracting base sources\n"
    "Comparing with origin/main · installing base dependencies\n"
    "Comparing with origin/main · rendering base catalogue\n"
    "Comparing with origin/main · rendering base catalogue · 0 of 1 document\n"
    "Comparing with origin/main · finding changes\n"
    "Changes ready · 1 change · 1 moved · 2 ignored-only (1m 03s)\n"
    "Writing static output…\n"
    "Writing static output (21ms)\n"
    "Preparing upload…\n"
    "Preparing upload (15ms)\n"
    "Uploading catalogue…\n"
    "Uploading 2 of 26 files · 4.1 KiB\n"
)


class RecordingStreamTests(unittest.TestCase):
    def test_private_paths_vary_but_result_bytes_and_path_structure_stay_checked(self):
        recorded = stdout("/recorded", "a")
        actual = stdout("/fresh", "b")
        for case in ["success", "invalid-bundle", "too-large"]:
            name = f"mokly-publish-{case}.stdout.txt"
            with self.subTest(case=case):
                self.assertTrue(recording_matches(name, actual, recorded))
                for changed in [actual.replace(b"18 files", b"19 files"),
                                actual.replace(b"/fresh/cache", b"/another/cache"),
                                actual.replace(b"/site\n", b"/other\n"),
                                actual + b"unexpected output\n"]:
                    self.assertFalse(recording_matches(name, changed, recorded))

    def test_publish_progress_can_vary_among_the_exact_durable_lines(self):
        name = "mokly-publish-success.stdout.txt"
        build, cache, result = stdout("/fresh", "b").split(b"\n", 2)
        before_cache, ending = PROGRESS.split("Rendering catalogue (", 1)
        after_cache = "Rendering catalogue (" + ending
        redraw_after_cache = after_cache.replace(" · finding changes\n", " · finding changes\r\n")
        redraw_after_cache = redraw_after_cache.replace(
            "Changes ready · 1 change · 1 moved · 2 ignored-only (1m 03s)",
            "Changes unavailable · unavailable base (9.5s)",
        )
        recorded = stdout("/recorded", "a")
        for first, last in [
            (before_cache, after_cache),
            (before_cache.replace("…\n", "…\r"), redraw_after_cache),
        ]:
            with self.subTest(first=first, last=last):
                actual = build + b"\n" + first.encode() + cache + b"\n" + last.encode() + result
                self.assertTrue(recording_matches(name, actual, recorded))

    def test_progress_shaped_extra_text_and_changed_results_still_fail(self):
        name = "mokly-publish-success.stdout.txt"
        build, cache, result = stdout("/fresh", "b").split(b"\n", 2)
        actual = build + b"\n" + cache + b"\n" + PROGRESS.encode() + result
        expected = stdout("/recorded")
        for changed in [
            actual.replace(b"18 files", b"19 files"),
            actual.replace(b"(105ms)\n", b"(105ms) extra\n"),
            actual.replace(b"reading base catalogue\n", b"reading base catalogue now\n"),
            actual.replace(b"26 files", b"26 file"),
            actual + b"unexpected output\n",
        ]:
            with self.subTest(changed=changed):
                self.assertFalse(recording_matches(name, changed, expected))

    def test_timing_identity_and_clock_vary_but_other_json_bytes_stay_exact(self):
        name = "mokly-publish-timings.stderr.txt"
        actual = TIMING.replace(b"123", b"456").replace(b'"elapsedMs":0', b'"elapsedMs":0.25')
        self.assertTrue(recording_matches(name, actual, TIMING))
        for changed in [actual.replace(b'"core"', b'"sidecar"'),
                        actual.replace(b'"id":1', b'"id":2'),
                        actual.replace(b'"pid":456', b'"pid":"456"'),
                        actual.replace(b'"pid":456', b'"pid": 456'),
                        actual.rstrip(b"\n")]:
            with self.subTest(changed=changed):
                self.assertFalse(recording_matches(name, changed, TIMING))

    def test_refusal_streams_and_exit_statuses_remain_byte_exact(self):
        for name, data in [("mokly-publish-git-uncommitted.stdout.txt", b""),
                           ("mokly-publish-git-uncommitted.stderr.txt", b"refusal\n"),
                           ("mokly-publish-success.exit.txt", b"0\n")]:
            with self.subTest(name=name):
                self.assertTrue(recording_matches(name, data, data))
                self.assertFalse(recording_matches(name, data + b"changed\n", data))


if __name__ == "__main__":
    unittest.main()

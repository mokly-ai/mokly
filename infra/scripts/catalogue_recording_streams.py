"""Compare raw recordings while reading their operation-specific values separately."""

import json
import math
import re


PUBLISH_STDOUT = {f"mokly-publish-{case}.stdout.txt" for case in
                  ("success", "invalid-bundle", "too-large")}
TIMING = "mokly-publish-timings.stderr.txt"
BUILD_PREFIX = b"Mokly publish build: "
CACHE_PREFIX = b"Mokly cache: "
BUILD = re.compile(BUILD_PREFIX + rb"(/[^\r\n]+)/tmp/mokly-publish-[A-Za-z0-9_-]+/site\n")
CACHE = re.compile(CACHE_PREFIX + rb"(/[^\r\n]+)/cache/mokly/[a-f0-9]{64}\n")
TIMING_VALUE = re.compile(
    rb'"(?P<key>session|pid|elapsedMs)"\s*:\s*'
    rb'(?P<value>"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)'
)

DOT = " · ".encode()
COMPARISON = rb"Comparing with [^\r\n]+"
PHASE = rb"(?:Loading configuration|Rendering catalogue|Writing static output|Preparing upload|Uploading catalogue)"
STEP = COMPARISON + DOT + (
    rb"(?:reading base catalogue|extracting base sources|installing base dependencies"
    rb"|rendering base catalogue|finding changes)"
)
RENDER = rb"(?:Rendering catalogue|" + COMPARISON + DOT + rb"rendering base catalogue)"
NUMBER = rb"(?:0|[1-9][0-9]*)"
TIME = rb" \((?:[0-9]+ms|[0-9]+\.[0-9]s|[0-9]+m [0-5][0-9]s)\)"


def counted(noun):
    """Match the singular count and the plural counts of one noun."""
    return rb"(?:1 " + noun + rb"|(?:0|[2-9]|[1-9][0-9]+) " + noun + rb"s)"


PROGRESS = re.compile(
    rb"(?:"
    + rb"(?:" + PHASE + rb"|" + COMPARISON + rb")" + "…".encode()
    + rb"|" + STEP
    + rb"|" + RENDER + DOT + NUMBER + rb" of " + counted(b"document")
    + rb"|Uploading " + NUMBER + rb" of " + counted(b"file") + DOT
    + rb"(?:[0-9]+ B|[0-9]+\.[0-9] [KMGT]iB)"
    + rb")(?:\r\n?|\n)"
    + rb"|" + PHASE + TIME + rb"\n"
    + rb"|Changes ready" + DOT + counted(b"change")
    + rb"(?:" + DOT + rb"[1-9][0-9]* moved)?"
    + rb"(?:" + DOT + rb"[1-9][0-9]* ignored-only)?" + TIME + rb"\n"
    + rb"|Changes unavailable" + DOT + rb"[^\r\n]+" + TIME + rb"\n"
)


def publish_parts(data):
    """Check the private paths and retain the exact non-progress result bytes."""
    lines = [line for line in data.splitlines(keepends=True) if not PROGRESS.fullmatch(line)]
    paths = [line for line in lines if line.startswith((BUILD_PREFIX, CACHE_PREFIX))]
    if len(paths) != 2 or paths != lines[:2] or not data.startswith(BUILD_PREFIX):
        raise ValueError("publish output needs its build and cache paths")
    build, cache = BUILD.fullmatch(paths[0]), CACHE.fullmatch(paths[1])
    if build is None or cache is None or build[1] != cache[1]:
        raise ValueError("publish output needs two private paths under the same runtime root")
    return b"".join(lines[2:])


def timing_parts(data):
    """Compare the original JSON bytes outside session, PID and elapsed values."""
    prefix = b"[mokly:timing] "
    if not data.startswith(prefix) or not data.endswith(b"\n"):
        raise ValueError("timing output needs its exact prefix and newline")
    event = json.loads(data[len(prefix):])
    if not isinstance(event, dict):
        raise ValueError("timing output must be an object")
    if not isinstance(event.get("session"), str) or not event["session"]:
        raise ValueError("timing output needs a session")
    if type(event.get("pid")) is not int or event["pid"] <= 0:
        raise ValueError("timing output needs a process ID")
    elapsed = event.get("elapsedMs")
    if type(elapsed) not in (int, float) or not math.isfinite(elapsed):
        raise ValueError("timing output needs an elapsed number")
    fragments, keys, cursor = [], [], 0
    for match in TIMING_VALUE.finditer(data):
        keys.append(match["key"])
        fragments.append(data[cursor:match.start("value")])
        cursor = match.end("value")
    if sorted(keys) != [b"elapsedMs", b"pid", b"session"]:
        raise ValueError("timing output needs each variable field exactly once")
    fragments.append(data[cursor:])
    return fragments


def recording_matches(name, actual, recorded):
    """Allow variable paths, timing values, and recognized publish progress."""
    try:
        if name in PUBLISH_STDOUT:
            return publish_parts(actual) == publish_parts(recorded)
        if name == TIMING:
            return timing_parts(actual) == timing_parts(recorded)
    except (KeyError, TypeError, ValueError, OverflowError):
        return False
    return actual == recorded

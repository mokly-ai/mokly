#!/usr/bin/env python3
"""Probe the internal connect route of each ready API pod of a stable environment.

Usage: connect-probe.py main-preview|production, with MKC_REGION set. From the
first ready catalogue pod, a screen request for an unknown link must get 421.
From the first ready app pod, it must get no answer, because the connect
network policies admit only API and catalogue pods.
"""

import ipaddress
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time


PROJECT = "mokly-508518"
CLUSTER = "mkc-autopilot"
ENVIRONMENTS = ("main-preview", "production")
ATTEMPTS = 3
PAUSE_SECONDS = 5
GCLOUD_TIMEOUT_SECONDS = 120
KUBECTL_TIMEOUT_SECONDS = 60
# timeout exits with 124 when the request gets no answer within 5 seconds.
NO_ANSWER_STATUS = 124
MISDIRECTED = "HTTP/1.1 421 Misdirected Request"
# The address and the port are positional arguments of bash, never shell source.
SCRIPT = ('exec 3<>"/dev/tcp/$1/$2"; printf '
          r"'GET /links/00000000-0000-0000-0000-000000000000/screen/ HTTP/1.1\r\n"
          r"Host: api\r\nConnection: close\r\n\r\n' >&3; head -n 1 <&3")


class ProbeError(Exception):
    """An input, a command or a pod listing that stops an attempt or the run."""


def settings(arguments, variables):
    """Validate the environment and the region before any command runs."""
    if len(arguments) != 1 or arguments[0] not in ENVIRONMENTS:
        raise ProbeError("Supply main-preview or production")
    region = variables.get("MKC_REGION", "")
    if not re.fullmatch(r"[a-z]+-[a-z]+[0-9]+", region):
        raise ProbeError("Set MKC_REGION to a region such as us-central1")
    return arguments[0], region


def trimmed(text):
    """Return command output on one line."""
    return " ".join(text.split())


class Cluster:
    """Run gcloud and kubectl for one cluster context and one namespace only."""

    def __init__(self, runner, variables, directory, environment, region):
        self.runner = runner
        self.kubeconfig = str(Path(directory) / "kubeconfig")
        self.variables = dict(variables, KUBECONFIG=self.kubeconfig)
        self.region = region
        self.namespace = f"mkc-{environment}"

    def run(self, command, timeout, name):
        """Run one command with a local timeout and capture its output."""
        try:
            return self.runner(command, capture_output=True, text=True, errors="replace",
                               env=self.variables, timeout=timeout, check=False)
        except subprocess.TimeoutExpired as error:
            raise ProbeError(f"{name} timed out after {timeout} s") from error

    def select(self):
        """Write the credentials of the one cluster to the private kubeconfig."""
        result = self.run(["gcloud", "container", "clusters", "get-credentials", CLUSTER,
                           f"--region={self.region}", f"--project={PROJECT}", "--dns-endpoint"],
                          GCLOUD_TIMEOUT_SECONDS, "gcloud get-credentials")
        if result.returncode:
            raise ProbeError(f"gcloud get-credentials exited {result.returncode}: "
                             f"{trimmed(result.stderr)}")

    def kubectl(self, arguments, name):
        return self.run(["kubectl", "--kubeconfig", self.kubeconfig,
                         "--context", f"gke_{PROJECT}_{self.region}_{CLUSTER}",
                         "--namespace", self.namespace, *arguments],
                        KUBECTL_TIMEOUT_SECONDS, name)


def field(value, *path):
    """Return the value at a path of JSON object keys, or None."""
    for key in path:
        value = value.get(key) if isinstance(value, dict) else None
    return value


def listed(value):
    return value if isinstance(value, list) else []


def ready(pod):
    """A pod counts when it runs, is ready and is not being deleted."""
    return (field(pod, "status", "phase") == "Running" and
            field(pod, "metadata", "deletionTimestamp") is None and
            isinstance(field(pod, "metadata", "name"), str) and
            any(field(condition, "type") == "Ready" and field(condition, "status") == "True"
                for condition in listed(field(pod, "status", "conditions"))))


def ready_pods(cluster, workload):
    """List the ready pods of one workload by name; no ready pod fails the attempt."""
    result = cluster.kubectl(["get", "pods", "--selector", f"app.kubernetes.io/name={workload}",
                              "--output", "json"], "kubectl get pods")
    if result.returncode:
        raise ProbeError(f"kubectl get pods for {workload} exited {result.returncode}: "
                         f"{trimmed(result.stderr)}")
    try:
        items = field(json.loads(result.stdout), "items")
    except ValueError:
        items = None
    if not isinstance(items, list):
        raise ProbeError(f"kubectl get pods for {workload} returned no pod list")
    pods = sorted((pod for pod in items if ready(pod)), key=lambda pod: pod["metadata"]["name"])
    if not pods:
        raise ProbeError(f"no ready {workload} pod")
    return pods


def target(pod):
    """Return the name, the address and the connect port of an API pod."""
    name = pod["metadata"]["name"]
    address = field(pod, "status", "podIP")
    try:
        # ip_address also accepts an integer, so only a string can name the address.
        address = str(ipaddress.ip_address(address if isinstance(address, str) else ""))
    except ValueError:
        raise ProbeError(f"API pod {name} has no valid pod IP") from None
    ports = [port for container in listed(field(pod, "spec", "containers"))
             if field(container, "name") == "api"
             for port in listed(field(container, "ports")) if field(port, "name") == "connect"]
    port = field(ports[0], "containerPort") if ports else None
    if type(port) is not int or not 1 <= port <= 65535:
        raise ProbeError(f"API pod {name} has no valid connect port")
    return name, address, port


def check(cluster, source, source_pod, name, address, port):
    """Send the request from one source pod to one API pod; return its result and line."""
    label = f"{source} to {name}"
    try:
        result = cluster.kubectl(["exec", source_pod, "-c", source, "--", "timeout", "5", "bash",
                                  "-c", SCRIPT, "connect-probe", address, str(port)],
                                 "kubectl exec")
    except ProbeError as error:
        return False, f"{label}: {error}"
    line = result.stdout.split("\n", 1)[0].removesuffix("\r")
    if source == "catalogue" and result.returncode == 0 and line == MISDIRECTED:
        return True, f"{label}: {MISDIRECTED}"
    if source == "app" and result.returncode == NO_ANSWER_STATUS and result.stdout == "":
        return True, f"{label}: no answer"
    received = repr(line) if line else "no status line"
    detail = f"exit {result.returncode}, {received}, stderr: {trimmed(result.stderr) or 'empty'}"
    return False, f"{label}: {detail.replace(address, '[pod IP]')}"


def attempt(cluster):
    """List the pods again, then send each request; return (passed, line) pairs."""
    pods = {workload: ready_pods(cluster, workload) for workload in ("api", "catalogue", "app")}
    targets = [target(pod) for pod in pods["api"]]
    return [check(cluster, source, pods[source][0]["metadata"]["name"], *api)
            for api in targets for source in ("catalogue", "app")]


def probe(cluster, sleep):
    """Pass on the first attempt in which every request passes; a pod can stop mid-attempt."""
    for number in range(1, ATTEMPTS + 1):
        if number > 1:
            sleep(PAUSE_SECONDS)
        try:
            results = attempt(cluster)
            failure = "; ".join(line for passed, line in results if not passed)
        except ProbeError as error:
            results, failure = [], str(error)
        if not failure:
            break
        print(f"Connect probe attempt {number} failed: {failure}", file=sys.stderr, flush=True)
    for passed, line in results:
        print(("PASS " if passed else "FAIL ") + line, flush=True)
    return 1 if failure else 0


def main(arguments=None, variables=None, runner=subprocess.run, sleep=time.sleep):
    arguments = sys.argv[1:] if arguments is None else arguments
    variables = os.environ if variables is None else variables
    try:
        environment, region = settings(arguments, variables)
        with tempfile.TemporaryDirectory(prefix="mkc-connect-probe-") as directory:
            cluster = Cluster(runner, variables, directory, environment, region)
            cluster.select()
            return probe(cluster, sleep)
    except ProbeError as error:
        print(f"Connect probe failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

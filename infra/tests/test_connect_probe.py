"""The connect probe proves the internal route of each ready API pod and refuses other answers."""

import contextlib
import io
import json
import os
import stat
import subprocess
import unittest

from support import load

probe = load("connect-probe")
VARIABLES = {"MKC_REGION": "us-central1", "PATH": "/usr/bin"}
CONTEXT = "gke_mokly-508518_us-central1_mkc-autopilot"
GCLOUD = ["gcloud", "container", "clusters", "get-credentials", "mkc-autopilot",
          "--region=us-central1", "--project=mokly-508518", "--dns-endpoint"]
SCRIPT = ('exec 3<>"/dev/tcp/$1/$2"; printf \'GET /links/00000000-0000-0000-0000-000000000000/'
          'screen/ HTTP/1.1\\r\\nHost: api\\r\\nConnection: close\\r\\n\\r\\n\' >&3; head -n 1 <&3')
API_PORTS = [{"name": "http", "containerPort": 8080, "protocol": "TCP"},
             {"name": "connect", "containerPort": 18090, "protocol": "TCP"}]
DELETED = "2026-12-08T10:00:00Z"


def answer(status, stdout="", stderr=""):
    return subprocess.CompletedProcess([], status, stdout, stderr)


MISDIRECTED = answer(0, "HTTP/1.1 421 Misdirected Request\r\n")
NO_ANSWER = answer(124, stderr="command terminated with exit code 124\n")


def pod(name, address, phase="Running", ready="True", deleted=None, ports=None):
    """Return one pod in the shape of kubectl get pods --output json."""
    workload = name.split("-")[0]
    metadata = {"name": name, "namespace": "mkc-main-preview",
                "labels": {"app.kubernetes.io/name": workload, "pod-template-hash": "6f9d"}}
    if deleted:
        metadata["deletionTimestamp"] = deleted
    return {
        "apiVersion": "v1", "kind": "Pod", "metadata": metadata,
        "spec": {"containers": [{"name": workload, "image": workload + ":test", "ports": ports or [
            {"name": "http", "containerPort": 8080, "protocol": "TCP"}]}]},
        "status": {"phase": phase, "podIP": address, "podIPs": [{"ip": address}], "conditions": [
            {"type": "Initialized", "status": "True"}, {"type": "Ready", "status": ready},
            {"type": "ContainersReady", "status": ready}, {"type": "PodScheduled", "status": "True"}]},
    }


def pods():
    """Two API pods, two catalogue pods and one app pod, listed out of name order."""
    return {
        "api": [pod("api-6f9d-x2", "10.8.0.12", ports=API_PORTS),
                pod("api-6f9d-k7", "10.8.0.13", ports=API_PORTS)],
        "catalogue": [pod("catalogue-7c4b-zz", "10.8.1.20"), pod("catalogue-7c4b-aa", "10.8.1.21")],
        "app": [pod("app-5d8f-q1", "10.8.2.30")],
    }


def one_api_pod():
    listed = pods()
    listed["api"] = [pod("api-6f9d-x2", "10.8.0.12", ports=API_PORTS)]
    return listed


class Tools:
    """Answers gcloud and kubectl by command, and records each argument list and its options."""

    def __init__(self, listed, catalogue=(MISDIRECTED,), app=(NO_ANSWER,), gcloud=None):
        self.listed = listed
        self.answers = {"catalogue": list(catalogue), "app": list(app)}
        self.gcloud = gcloud or answer(0, stderr="kubeconfig entry generated for mkc-autopilot.\n")
        self.commands, self.options, self.directories = [], [], []

    def __call__(self, command, **options):
        self.commands.append(command)
        self.options.append(options)
        if command[0] == "gcloud":
            kubeconfig = (options.get("env") or {}).get("KUBECONFIG")
            directory = os.path.dirname(kubeconfig) if kubeconfig else None
            mode = stat.S_IMODE(os.stat(directory).st_mode) if directory else None
            self.directories.append((directory, mode))
            return self.gcloud
        if "get" in command:
            selector = command[command.index("--selector") + 1]
            listed = self.listed[selector.removeprefix("app.kubernetes.io/name=")]
            if isinstance(listed, subprocess.CompletedProcess):
                return listed
            return answer(0, json.dumps({"apiVersion": "v1", "kind": "List", "items": listed}))
        answers = self.answers[command[command.index("-c") + 1]]
        result = answers.pop(0) if len(answers) > 1 else answers[0]
        if isinstance(result, Exception):
            raise result
        return result

    def kubeconfig(self):
        """Return the KUBECONFIG of the first call, which every kubectl call must name."""
        return (self.options[0].get("env") or {}).get("KUBECONFIG") if self.options else None


def run(tools, arguments=("main-preview",), variables=VARIABLES):
    """Run the probe with the fake tools and a sleep that records its seconds."""
    sleeps = []
    stdout, stderr = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
        status = probe.main(list(arguments), dict(variables), tools, sleeps.append)
    return status, sleeps, stdout.getvalue(), stderr.getvalue()


def kubectl(kubeconfig, namespace, *arguments):
    return ["kubectl", "--kubeconfig", kubeconfig, "--context", CONTEXT,
            "--namespace", namespace, *arguments]


def listing(kubeconfig, workload, namespace="mkc-main-preview"):
    return kubectl(kubeconfig, namespace, "get", "pods", "--selector",
                   "app.kubernetes.io/name=" + workload, "--output", "json")


def request(kubeconfig, source, container, address, namespace="mkc-main-preview"):
    return kubectl(kubeconfig, namespace, "exec", source, "-c", container, "--", "timeout", "5",
                   "bash", "-c", SCRIPT, "connect-probe", address, "18090")


class ConnectProbeTests(unittest.TestCase):
    def test_every_check_passes_with_the_exact_commands_of_one_cluster_and_namespace(self):
        for environment, namespace in (("main-preview", "mkc-main-preview"),
                                       ("production", "mkc-production")):
            with self.subTest(environment=environment):
                tools = Tools(pods())
                status, sleeps, stdout, stderr = run(tools, [environment])
                config = tools.kubeconfig()
                self.assertEqual((status, sleeps, stderr), (0, [], ""))
                self.assertEqual(tools.commands, [
                    GCLOUD, listing(config, "api", namespace), listing(config, "catalogue", namespace),
                    listing(config, "app", namespace),
                    request(config, "catalogue-7c4b-aa", "catalogue", "10.8.0.13", namespace),
                    request(config, "app-5d8f-q1", "app", "10.8.0.13", namespace),
                    request(config, "catalogue-7c4b-aa", "catalogue", "10.8.0.12", namespace),
                    request(config, "app-5d8f-q1", "app", "10.8.0.12", namespace),
                ])
                self.assertEqual(tools.options[0]["env"], dict(VARIABLES, KUBECONFIG=config))
                self.assertEqual([options["timeout"] for options in tools.options], [120] + [60] * 7)
                self.assertEqual(stdout.splitlines(), [
                    "PASS catalogue to api-6f9d-k7: HTTP/1.1 421 Misdirected Request",
                    "PASS app to api-6f9d-k7: no answer",
                    "PASS catalogue to api-6f9d-x2: HTTP/1.1 421 Misdirected Request",
                    "PASS app to api-6f9d-x2: no answer",
                ])

    def test_pods_that_do_not_run_are_not_ready_or_are_being_deleted_are_skipped(self):
        tools = Tools({
            "api": [pod("api-1-pending", "10.8.0.21", phase="Pending", ports=API_PORTS),
                    pod("api-2-unready", "10.8.0.22", ready="False", ports=API_PORTS),
                    pod("api-3-deleting", "10.8.0.23", deleted=DELETED, ports=API_PORTS),
                    pod("api-4-ready", "10.8.0.24", ports=API_PORTS)],
            "catalogue": [pod("catalogue-1-deleting", "10.8.1.21", deleted=DELETED),
                          pod("catalogue-2-ready", "10.8.1.22")],
            "app": [pod("app-1-unready", "10.8.2.31", ready="False"), pod("app-2-ready", "10.8.2.32")],
        })
        status, _, _, _ = run(tools)
        config = tools.kubeconfig()
        self.assertEqual([command for command in tools.commands if "exec" in command], [
            request(config, "catalogue-2-ready", "catalogue", "10.8.0.24"),
            request(config, "app-2-ready", "app", "10.8.0.24"),
        ])
        self.assertEqual(status, 0)

    def test_a_catalogue_answer_other_than_421_fails_after_three_attempts(self):
        refused = ("bash: line 1: /dev/tcp/10.8.0.12/18090: Connection refused\n"
                   "command terminated with exit code 1\n")
        for name, result, line in (
            ("connection refused", answer(1, stderr=refused),
             "exit 1, no status line, stderr: bash: line 1: /dev/tcp/[pod IP]/18090: "
             "Connection refused command terminated with exit code 1"),
            ("another status", answer(0, "HTTP/1.1 404 Not Found\r\n"),
             "exit 0, 'HTTP/1.1 404 Not Found', stderr: empty"),
            ("421 from a failed exec", answer(1, "HTTP/1.1 421 Misdirected Request\r\n", "error: stream closed\n"),
             "exit 1, 'HTTP/1.1 421 Misdirected Request', stderr: error: stream closed"),
            ("no answer", NO_ANSWER,
             "exit 124, no status line, stderr: command terminated with exit code 124"),
            ("local timeout", subprocess.TimeoutExpired(["kubectl"], 60),
             "kubectl exec timed out after 60 s"),
        ):
            with self.subTest(name=name):
                tools = Tools(one_api_pod(), catalogue=[result])
                status, sleeps, stdout, stderr = run(tools)
                self.assertEqual((status, sleeps), (1, [5, 5]))
                self.assertEqual(stdout.splitlines(), ["FAIL catalogue to api-6f9d-x2: " + line,
                                                       "PASS app to api-6f9d-x2: no answer"])
                self.assertEqual(stderr.splitlines(), [
                    f"Connect probe attempt {number} failed: catalogue to api-6f9d-x2: {line}"
                    for number in (1, 2, 3)])
                self.assertEqual(sum("app.kubernetes.io/name=api" in command
                                     for command in tools.commands), 3)
                self.assertNotIn("10.8.0.12", stdout + stderr)

    def test_an_app_answer_other_than_no_answer_fails(self):
        for name, result, line in (
            ("421 answer", MISDIRECTED, "exit 0, 'HTTP/1.1 421 Misdirected Request', stderr: empty"),
            ("connection refused", answer(1, stderr="bash: connect: Connection refused\n"),
             "exit 1, no status line, stderr: bash: connect: Connection refused"),
            ("answer before the timeout", answer(124, "HTTP/1.1 421 Misdirected Request\r\n"),
             "exit 124, 'HTTP/1.1 421 Misdirected Request', stderr: empty"),
        ):
            with self.subTest(name=name):
                tools = Tools(one_api_pod(), app=[result])
                status, sleeps, stdout, _ = run(tools)
                self.assertEqual((status, sleeps), (1, [5, 5]))
                self.assertEqual(stdout.splitlines(), [
                    "PASS catalogue to api-6f9d-x2: HTTP/1.1 421 Misdirected Request",
                    "FAIL app to api-6f9d-x2: " + line])

    def test_a_failed_attempt_and_then_a_passed_attempt_pass_after_one_pause(self):
        refused = answer(1, stderr="bash: connect: Connection refused\n")
        tools = Tools(one_api_pod(), catalogue=[refused, MISDIRECTED])
        status, sleeps, stdout, stderr = run(tools)
        self.assertEqual((status, sleeps), (0, [5]))
        self.assertEqual(stdout.splitlines(), [
            "PASS catalogue to api-6f9d-x2: HTTP/1.1 421 Misdirected Request",
            "PASS app to api-6f9d-x2: no answer"])
        self.assertEqual(stderr, "Connect probe attempt 1 failed: catalogue to api-6f9d-x2: "
                                 "exit 1, no status line, stderr: bash: connect: Connection refused\n")

    def test_missing_ready_pods_and_invalid_api_pod_values_fail_every_attempt(self):
        http_only = [{"name": "http", "containerPort": 8080, "protocol": "TCP"}]
        out_of_range = [{"name": "connect", "containerPort": 65536, "protocol": "TCP"}]
        for name, workload, listed, reason in (
            ("no ready api pod", "api",
             [pod("api-6f9d-x2", "10.8.0.12", ready="False", ports=API_PORTS)], "no ready api pod"),
            ("no catalogue pod", "catalogue", [], "no ready catalogue pod"),
            ("no running app pod", "app", [pod("app-5d8f-q1", "10.8.2.30", phase="Succeeded")],
             "no ready app pod"),
            ("no connect port", "api", [pod("api-6f9d-x2", "10.8.0.12", ports=http_only)],
             "API pod api-6f9d-x2 has no valid connect port"),
            ("connect port out of range", "api", [pod("api-6f9d-x2", "10.8.0.12", ports=out_of_range)],
             "API pod api-6f9d-x2 has no valid connect port"),
            ("pod IP that is not an address", "api", [pod("api-6f9d-x2", "10.8.0", ports=API_PORTS)],
             "API pod api-6f9d-x2 has no valid pod IP"),
            ("failed listing", "api", answer(1, stderr="Unable to connect to the server: i/o timeout\n"),
             "kubectl get pods for api exited 1: Unable to connect to the server: i/o timeout"),
        ):
            with self.subTest(name=name):
                listing_by_workload = one_api_pod()
                listing_by_workload[workload] = listed
                tools = Tools(listing_by_workload)
                status, sleeps, stdout, stderr = run(tools)
                self.assertEqual((status, sleeps, stdout), (1, [5, 5], ""))
                self.assertEqual(stderr.splitlines(), [
                    f"Connect probe attempt {number} failed: {reason}" for number in (1, 2, 3)])
                self.assertEqual([command for command in tools.commands if "exec" in command], [])

    def test_inputs_outside_the_stable_environments_fail_before_any_command(self):
        environments = "Connect probe failed: Supply main-preview or production\n"
        region = "Connect probe failed: Set MKC_REGION to a region such as us-central1\n"
        for arguments, variables, message in (
            ([], VARIABLES, environments),
            (["preview-pr-1"], VARIABLES, environments),
            (["main-preview", "production"], VARIABLES, environments),
            (["main-preview"], {"PATH": "/usr/bin"}, region),
            (["main-preview"], {"MKC_REGION": "us-central"}, region),
            (["production"], {"MKC_REGION": "US-CENTRAL1"}, region),
            (["production"], {"MKC_REGION": "us-central1\n"}, region),
        ):
            with self.subTest(arguments=arguments, variables=variables):
                tools = Tools(pods())
                status, sleeps, stdout, stderr = run(tools, arguments, variables)
                self.assertEqual((status, tools.commands, sleeps, stdout, stderr),
                                 (1, [], [], "", message))

    def test_the_private_kubeconfig_directory_is_gone_after_a_run(self):
        denied = answer(1, stderr="ERROR: (gcloud.container.clusters.get-credentials) Permission denied\n")
        for name, gcloud, expected in (
            ("passed run", None, (0, 8, "")),
            ("failed credentials", denied, (1, 1, "Connect probe failed: gcloud get-credentials "
                                                  "exited 1: ERROR: (gcloud.container.clusters."
                                                  "get-credentials) Permission denied\n")),
        ):
            with self.subTest(name=name):
                tools = Tools(pods(), gcloud=gcloud)
                status, _, _, stderr = run(tools)
                self.assertEqual((status, len(tools.commands), stderr), expected)
                self.assertEqual(len(tools.directories), 1)
                directory, mode = tools.directories[0]
                self.assertEqual(mode, 0o700)
                self.assertFalse(os.path.exists(directory))

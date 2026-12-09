"""Branch sandbox settings, the E2B key that they share with builds, and rejected groups."""

import difflib
import json

from build_contract import BUILD_KEYS, DISABLED as NO_BUILDS, ENABLED as BUILDS
from chart_support import environment, parse_yaml, resource


REFERENCE = "branchtemplate:4f8b1c2a-9d3e-4a7b-b6c5-0e1f2a3b4c5d"
ENABLED = {"enabled": True, "template": REFERENCE, "deploymentId": "fixture-branches", "perProcess": 6}
BRANCH_KEYS = {"MKC_E2B_BRANCH_TEMPLATE", "MKC_E2B_BRANCH_DEPLOYMENT_ID",
               "MKC_BRANCH_SANDBOXES_PER_PROCESS"}
WORKLOADS = ("api", "app", "catalogue")


def with_group(options, group, builds=None):
    """Helm arguments with this branch group and, when given, this build group in place of the fixture's."""
    if builds is not None:
        setting = options.index("builds=" + json.dumps(BUILDS))
        options = [*options[:setting - 1], *options[setting + 1:], "--set-json", "builds=" + json.dumps(builds)]
    return ["helm", "template", "mokly-cloud", *options, "--set-json", "branchSandboxes=" + json.dumps(group)]


def check_delivery(rendered, api_keys):
    """Only the API gets E2B settings, and only its CSI class mounts the one E2B key."""
    documents = parse_yaml(rendered)
    for name in WORKLOADS:
        containers = resource(documents, "Deployment", name)["spec"]["template"]["spec"]["containers"]
        settings = environment(next(item for item in containers if item["name"] == name))
        assert (BUILD_KEYS | BRANCH_KEYS).intersection(settings) == (api_keys if name == "api" else set())
    for document in documents:
        if document["kind"] == "SecretProviderClass":
            paths = [item["path"] for item in parse_yaml(document["spec"]["parameters"]["secrets"])[0]]
            api = document["metadata"]["name"] == "api-secrets"
            assert paths.count("e2b-api-key") == (1 if api else 0), (document["metadata"]["name"], paths)
        if document["kind"] in ("Job", "CronJob"):
            pod = document["spec"]
            pod = (pod["jobTemplate"]["spec"] if document["kind"] == "CronJob" else pod)["template"]["spec"]
            for container in pod["containers"]:
                assert not BRANCH_KEYS.intersection(environment(container)), document["metadata"]["name"]
    containers = resource(documents, "Deployment", "api")["spec"]["template"]["spec"]["containers"]
    return environment(next(item for item in containers if item["name"] == "api"))


def check_golden(rendered, path, update):
    """Compare the render with both groups on to its golden, which the settings parity reads."""
    if update:
        path.write_text(rendered)
    expected = path.read_text()
    if expected != rendered:
        raise AssertionError("".join(difflib.unified_diff(
            expected.splitlines(True), rendered.splitlines(True), fromfile=str(path), tofile="rendered")))


def check_branch_sandboxes(options, run, golden, environment_name, update):
    """Check the group beside builds and alone; return the render with both on for the settings parity."""
    if environment_name == "preview-pr":
        failure = run(with_group(options, ENABLED), False)
        assert "PR previews cannot enable branch sandboxes" in failure, failure
        return None
    both = run(with_group(options, ENABLED)).rstrip() + "\n"
    check_golden(both, golden / f"{environment_name}-branch-sandboxes.yaml", update)
    api = check_delivery(both, BUILD_KEYS | BRANCH_KEYS)
    assert api["MKC_E2B_BRANCH_TEMPLATE"] == {"value": ENABLED["template"]}
    assert api["MKC_E2B_BRANCH_DEPLOYMENT_ID"] == {"value": ENABLED["deploymentId"]}
    assert api["MKC_BRANCH_SANDBOXES_PER_PROCESS"] == {"value": "6"}
    alone = {key: value for key, value in ENABLED.items() if key != "perProcess"}
    api = check_delivery(run(with_group(options, alone, NO_BUILDS)), BRANCH_KEYS)
    assert api["MKC_BRANCH_SANDBOXES_PER_PROCESS"] == {"value": "4"}
    rejections = [
        (dict(ENABLED, template=""), None, "at '/branchSandboxes/template': minLength"),
        *((dict(ENABLED, template=template), None,
           f"at '/branchSandboxes/template': '{template}' does not match pattern")
          for template in ("branchtemplate", "branchtemplate:default", " " + REFERENCE)),
        (dict(ENABLED, deploymentId="UPPER"), None, "at '/branchSandboxes/deploymentId'"),
        (dict(ENABLED, apiKey="never-a-chart-secret"), None, "additional properties 'apiKey' not allowed"),
        (dict(NO_BUILDS, template="t"), None, "at '/branchSandboxes/template': maxLength"),
        (dict(NO_BUILDS, perProcess=4), None, "at '/branchSandboxes': 'not' failed"),
        (dict(ENABLED, deploymentId=BUILDS["deploymentId"]), None, "need a deploymentId apart from builds"),
    ]
    for ceiling in (0, 17, "4"):
        rejections.append((dict(ENABLED, perProcess=ceiling), None, "at '/branchSandboxes/perProcess'"))
    for group, builds, message in rejections:
        failure = run(with_group(options, group, builds), False)
        assert message in failure, failure
    no_github = with_group(options, ENABLED, NO_BUILDS)
    no_github[-2:-2] = ["--set", "github.enabled=false,github.appId=,github.clientId=,github.appSlug="]
    failure = run(no_github, False)
    assert "Branch sandboxes require GitHub configuration" in failure, failure
    print(f"PASS Helm {environment_name} branch sandboxes: API-only settings, the shared E2B key and rejected groups")
    return both

"""The operator list: a PR env value, and a stable API-only mount behind its flag."""

from chart_support import environment, parse_yaml, resource


def check_operator_list(documents, options, run, environment_name):
    """Check the operator list delivery of one environment's complete render."""
    if environment_name == "preview-pr":
        check_preview_operator_list(documents)
    else:
        check_stable_operator_secret(options, run, environment_name)


def check_preview_operator_list(documents):
    """A PR API names the shared preview account as its one operator."""
    api = resource(documents, "Deployment", "api")["spec"]["template"]["spec"]["containers"][0]
    settings = environment(api)
    assert settings.get("MKC_OPERATOR_EMAILS") == {"value": "preview@mokly.ai"}, settings


def check_stable_operator_secret(options, run, environment_name):
    """Mount the operator list into the stable API only while operators.enabled is true."""
    expected_name = (f"projects/mokly-508518/secrets/mkc-{environment_name}-operator-emails"
                     "/versions/latest")
    for enabled in (False, True):
        rendered = run(["helm", "template", "mokly-cloud", *options,
                        "--set", "operators.enabled=" + str(enabled).lower()])
        documents = parse_yaml(rendered)
        for workload in ("api", "catalogue"):
            provider = resource(documents, "SecretProviderClass", workload + "-secrets")
            secrets = parse_yaml(provider["spec"]["parameters"]["secrets"])[0]
            entries = [item for item in secrets if item["path"] == "operator-emails"]
            mounted = enabled and workload == "api"
            assert entries == ([{"resourceName": expected_name, "path": "operator-emails"}]
                               if mounted else []), (environment_name, workload, enabled)
        for document in documents:
            for container in containers(document):
                assert "MKC_OPERATOR_EMAILS" not in environment(container), document["metadata"]


def containers(document):
    """Every container and init container of a workload document."""
    spec = document.get("spec", {})
    if document["kind"] == "CronJob":
        spec = spec["jobTemplate"]["spec"]
    pod = spec.get("template", {}).get("spec", {})
    return [*pod.get("initContainers", []), *pod.get("containers", [])]

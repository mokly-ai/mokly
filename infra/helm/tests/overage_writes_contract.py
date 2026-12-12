"""Check the release value of the API's metered overage writes in stable releases."""

from chart_support import environment, parse_yaml, resource

# The value that each stable environment renders by default. The values change
# that turns the metered writes on for an environment changes its entry.
DEFAULTS = {"production": "false", "main-preview": "false"}


def api_environment(options, run, *changes):
    rendered = run(["helm", "template", "mokly-cloud", *options, *changes,
                    "--show-only", "templates/workloads.yaml"])
    api = resource(parse_yaml(rendered), "Deployment", "api")
    return environment(api["spec"]["template"]["spec"]["containers"][0])


def check_overage_writes(environment_name, options, run):
    """Each stable release renders its default value and follows a changed value."""
    if environment_name == "preview-pr":
        return
    rendered = api_environment(options, run)["MKC_BILLING_OVERAGE_WRITES"]
    assert rendered == {"value": DEFAULTS[environment_name]}, (environment_name, rendered)
    for value in ("true", "false"):
        changed = api_environment(options, run, "--set", f"api.billingOverageWrites={value}")
        assert changed["MKC_BILLING_OVERAGE_WRITES"] == {"value": value}, (environment_name, value)
    failure = run(["helm", "template", "mokly-cloud", *options,
                   "--set-string", "api.billingOverageWrites=maybe"], False)
    assert "billingOverageWrites" in failure, failure

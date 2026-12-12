"""Check the API-only secrets that one chart flag mounts, and where Mokly credits are refused."""

from chart_support import parse_yaml, resource


# Each boolean chart flag that mounts one Secret Manager secret into the API alone,
# and the settings that the flag needs in both of its states.
FLAGGED_API_SECRETS = (
    ("agentLogins.enabled", "secret-keys", []),
    ("moklyCredits.enabled", "anthropic-api-key", ["agentLogins.enabled=true"]),
)
# Each render starts with every flag of the table off, so no render reads an overlay's flag.
BASE = ",".join(f"{flag}=false" for flag, _, _ in FLAGGED_API_SECRETS)
# Each refused render sets agent logins itself, so that one guard alone refuses it.
REFUSALS = {
    "stable": ("agentLogins.enabled=false", "Mokly credits require agentLogins.enabled"),
    "preview": ("agentLogins.enabled=true", "Mokly credits are not enabled in PR environments"),
}


def render(options, run, changes, *arguments, accepted=True):
    return run(["helm", "template", "mokly-cloud", *options, "--set", BASE,
                "--set", ",".join(changes), *arguments], accepted)


def check_api_secrets(environment, options, run):
    preview = environment == "preview-pr"
    if not preview:
        check_stable_mounts(environment, options, run)
    logins, message = REFUSALS["preview" if preview else "stable"]
    failure = render(options, run, [logins, "moklyCredits.enabled=true"], accepted=False)
    assert message in failure, failure


def check_stable_mounts(environment, options, run):
    for flag, path, needs in FLAGGED_API_SECRETS:
        secret = {
            "resourceName": f"projects/mokly-508518/secrets/mkc-{environment}-{path}/versions/latest",
            "path": path,
        }
        for enabled, api_secrets in (("false", []), ("true", [secret])):
            changes = [*needs, f"{flag}={enabled}"]
            documents = parse_yaml(render(options, run, changes, "--show-only", "templates/bootstrap.yaml"))
            for workload in ("api", "catalogue"):
                csi = resource(documents, "SecretProviderClass", f"{workload}-secrets")
                objects, = parse_yaml(csi["spec"]["parameters"]["secrets"])
                mounted = [obj for obj in objects if obj["path"] == path]
                assert mounted == (api_secrets if workload == "api" else []), (
                    environment, changes, workload, mounted
                )

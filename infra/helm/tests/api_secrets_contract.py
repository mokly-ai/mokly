"""Check the API-only secrets that one chart flag mounts, and where Mokly credits are refused."""

from chart_support import parse_yaml, resource


# Each boolean chart flag that mounts one Secret Manager secret into the API alone,
# and the settings that the flag needs in both of its states.
FLAGGED_API_SECRETS = (
    ("agentLogins.enabled", "secret-keys", []),
    ("moklyCredits.enabled", "anthropic-api-key", ["agentLogins.enabled=true"]),
)


def check_api_secrets(environment, options, run):
    preview = environment == "preview-pr"
    if not preview:
        check_stable_mounts(environment, options, run)
    # PR overlays enable agent logins and stable overlays do not, so each refusal has one cause.
    message = ("Mokly credits are not enabled in PR environments" if preview
               else "Mokly credits require agentLogins.enabled")
    failure = run(["helm", "template", "mokly-cloud", *options, "--set", "moklyCredits.enabled=true"], False)
    assert message in failure, failure


def check_stable_mounts(environment, options, run):
    for flag, path, needs in FLAGGED_API_SECRETS:
        secret = {
            "resourceName": f"projects/mokly-508518/secrets/mkc-{environment}-{path}/versions/latest",
            "path": path,
        }
        for enabled, api_secrets in (("false", []), ("true", [secret])):
            settings = ",".join([*needs, f"{flag}={enabled}"])
            documents = parse_yaml(run([
                "helm", "template", "mokly-cloud", *options,
                "--set", settings, "--show-only", "templates/bootstrap.yaml",
            ]))
            for workload in ("api", "catalogue"):
                csi = resource(documents, "SecretProviderClass", f"{workload}-secrets")
                objects, = parse_yaml(csi["spec"]["parameters"]["secrets"])
                mounted = [obj for obj in objects if obj["path"] == path]
                assert mounted == (api_secrets if workload == "api" else []), (
                    environment, settings, workload, mounted
                )

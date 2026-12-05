"""Check the optional API encryption-key mount in the stable chart."""

from chart_support import parse_yaml, resource


def check_stable_secret_keys(environment, options, run):
    secret = {
        "resourceName": f"projects/mokly-508518/secrets/mkc-{environment}-secret-keys/versions/latest",
        "path": "secret-keys",
    }
    for enabled, api_keys in (("false", []), ("true", [secret])):
        documents = parse_yaml(run([
            "helm", "template", "mokly-cloud", *options,
            "--set", f"agentLogins.enabled={enabled}", "--show-only", "templates/bootstrap.yaml",
        ]))
        for workload in ("api", "catalogue"):
            csi = resource(documents, "SecretProviderClass", f"{workload}-secrets")
            objects, = parse_yaml(csi["spec"]["parameters"]["secrets"])
            keys = [obj for obj in objects if obj["path"] == "secret-keys"]
            assert keys == (api_keys if workload == "api" else []), (
                environment, enabled, workload, keys
            )

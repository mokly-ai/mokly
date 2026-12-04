"""Check the optional API encryption-key mount in the stable chart."""

from chart_support import parse_yaml, resource


def check_stable_secret_keys(documents, environment, options, run):
    enabled = parse_yaml(run([
        "helm", "template", "mokly-cloud", *options,
        "--set", "agentLogins.enabled=true", "--show-only", "templates/bootstrap.yaml",
    ]))
    secret = {
        "resourceName": f"projects/mokly-508518/secrets/mkc-{environment}-secret-keys/versions/latest",
        "path": "secret-keys",
    }
    for rendered, api_keys in ((documents, []), (enabled, [secret])):
        for workload in ("api", "catalogue"):
            csi = resource(rendered, "SecretProviderClass", f"{workload}-secrets")
            objects, = parse_yaml(csi["spec"]["parameters"]["secrets"])
            keys = [obj for obj in objects if obj["path"] == "secret-keys"]
            assert keys == (api_keys if workload == "api" else []), (workload, keys)

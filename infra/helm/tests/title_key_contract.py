"""Check the optional session title key mount: stable API only, never PR previews."""

from chart_support import parse_yaml, resource


def check_title_key(environment, options, run):
    if environment == "preview-pr":
        rendered = run([
            "helm", "template", "mokly-cloud", *options, "--set", "sessionTitles.enabled=true",
        ])
        assert "title-key" not in rendered, "PR previews must never mount the title key"
        return
    secret = {
        "resourceName": f"projects/mokly-508518/secrets/mkc-{environment}-title-key/versions/latest",
        "path": "title-key",
    }
    for enabled, api_keys in (("false", []), ("true", [secret])):
        documents = parse_yaml(run([
            "helm", "template", "mokly-cloud", *options,
            "--set", f"sessionTitles.enabled={enabled}", "--show-only", "templates/bootstrap.yaml",
        ]))
        for workload in ("api", "catalogue"):
            csi = resource(documents, "SecretProviderClass", f"{workload}-secrets")
            objects, = parse_yaml(csi["spec"]["parameters"]["secrets"])
            keys = [obj for obj in objects if obj["path"] == "title-key"]
            assert keys == (api_keys if workload == "api" else []), (
                environment, enabled, workload, keys
            )

"""Branch sandbox settings delivery: group validation beside GitHub and the build group."""

import json
import unittest

from support import load


RENDER = load("render-values")
GITHUB = {"enabled": True, "appId": "123", "clientId": "Iv1.fixture", "appSlug": "mokly-test"}
REFERENCE = "branchtemplate:4f8b1c2a-9d3e-4a7b-b6c5-0e1f2a3b4c5d"
BRANCHES = {"enabled": True, "template": REFERENCE, "deploymentId": "main-preview-branches"}
BUILDS = {"enabled": True, "template": "released-template:build", "deploymentId": "main-preview-builds"}
DIGEST = "us-central1-docker.pkg.dev/mokly-508518/mokly/fixture@sha256:" + "a" * 64


def values(environment, branches, github=GITHUB, builds=None):
    """Render the release values of one environment from its app-config groups."""
    config = {"github": github}
    for name, group in (("branchSandboxes", branches), ("builds", builds)):
        if group is not None:
            config[name] = group
    return RENDER.values(environment, {
        "MKC_DOMAIN": "example.invalid", "MKC_CATALOGUE_BASE_DOMAIN": "catalogues.invalid",
        "MKC_REVISION": "a" * 40, "MKC_REGION": "us-central1", "MKC_INGRESS_IP": "192.0.2.1",
        "MKC_PREVIEW_INGRESS_IP": "192.0.2.1", "MKC_PREVIEW_BLOBS_BUCKET": "mokly-508518-preview-blobs",
        "MKC_API_IMAGE": DIGEST, "MKC_APP_IMAGE": DIGEST, "MKC_CATALOGUE_IMAGE": DIGEST,
        "MKC_APP_CONFIG": json.dumps(config),
    })


class BranchSandboxValuesTests(unittest.TestCase):
    def test_absent_or_disabled_group_renders_the_disabled_group(self):
        for environment, github in (("production", GITHUB), ("preview-pr-42", {"enabled": False})):
            for group in (None, {"enabled": False}):
                with self.subTest(environment=environment, group=group):
                    self.assertEqual(values(environment, group, github)["branchSandboxes"], {"enabled": False})

    def test_complete_stable_group_keeps_its_reviewed_nonsecret_values(self):
        for environment in ("production", "main-preview"):
            for group in (BRANCHES, dict(BRANCHES, perProcess=16)):
                with self.subTest(environment=environment, group=group):
                    result = values(environment, group, builds=BUILDS)
                    self.assertEqual(result["branchSandboxes"], group)
                    self.assertNotIn("branchSandboxes", result["app"])

    def test_partial_groups_settings_beside_a_disabled_group_and_secrets_are_rejected(self):
        for group in ({}, {"enabled": "true"}, {"enabled": True},
                      {"enabled": True, "template": "template"},
                      {"enabled": True, "deploymentId": "production-branches"},
                      {"enabled": False, "template": "template"},
                      {"enabled": False, "perProcess": 4},
                      dict(BRANCHES, apiKey="secret"), dict(BRANCHES, deniedDestinations=[])):
            with self.subTest(group=group), self.assertRaises(ValueError):
                values("production", group)

    def test_template_deployment_and_ceiling_match_the_runtime_bounds(self):
        for change in ({"template": ""}, {"template": " template"}, {"template": 1},
                       {"deploymentId": "UPPER"}, {"deploymentId": "a" * 64},
                       {"perProcess": 0}, {"perProcess": 17}, {"perProcess": "4"}, {"perProcess": True}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                values("production", dict(BRANCHES, **change))
        for ceiling in (1, 16):
            self.assertEqual(values("production", dict(BRANCHES, perProcess=ceiling))
                             ["branchSandboxes"]["perProcess"], ceiling)

    def test_the_template_must_name_one_build_by_its_lowercase_uuid(self):
        message = ("^Branch sandbox template requires one build as TEMPLATE_ID:BUILD_ID, "
                   "where BUILD_ID is a lowercase UUID$")
        for template in ("branchtemplate", "branchtemplate:default", REFERENCE.upper()):
            with self.subTest(template=template), self.assertRaisesRegex(ValueError, message):
                values("production", dict(BRANCHES, template=template))

    def test_github_previews_and_the_build_inventory_bound_the_group(self):
        with self.assertRaisesRegex(ValueError, "^Branch sandboxes require GitHub configuration$"):
            values("production", BRANCHES, {"enabled": False})
        with self.assertRaisesRegex(ValueError, "^PR previews cannot enable branch sandboxes$"):
            values("preview-pr-42", BRANCHES, {"enabled": False})
        with self.assertRaisesRegex(ValueError, "^Branch sandboxes need a deploymentId apart from builds$"):
            values("production", BRANCHES, builds=dict(BUILDS, deploymentId=BRANCHES["deploymentId"]))
        alone = values("production", BRANCHES)
        self.assertEqual((alone["builds"], alone["branchSandboxes"]), ({"enabled": False}, BRANCHES))


if __name__ == "__main__":
    unittest.main()

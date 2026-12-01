//! The merged site suite rejects stale, missing, and failed prerequisite output.

use std::fs;
use std::process::Command;

use tempfile::tempdir;

use super::support::{FixtureFactory, TemporaryFixtures, failure, repository, success};

#[test]
fn site_stage_runs_the_complete_gate_and_propagates_output_failures() {
    let fixture = TemporaryFixtures.create();
    fixture.copy("xtask/scripts/strict-command.mjs");
    fixture.write(
        "package.json",
        r#"{
  "private": true,
  "scripts": {
    "build": "node -e \"require('node:fs').writeFileSync('workspace-built', 'ready')\"",
    "site:build": "node -e \"\"",
    "site:test": "node -e \"\"",
    "site:links": "node -e \"\"",
    "site:browser": "node scripts/site-check.mjs"
  }
}"#,
    );
    fixture.write(
        "scripts/site-check.mjs",
        r#"import { readFile } from "node:fs/promises";
await readFile("workspace-built", "utf8");
let source;
let output;
try {
  source = await readFile("apps/site/source.html", "utf8");
  output = await readFile("apps/site/dist/index.html", "utf8");
} catch {
  throw new Error("site output missing");
}
if (source !== output) throw new Error("site output stale");
"#,
    );
    fixture.write("apps/site/source.html", "<h1>Current</h1>\n");
    fixture.write("apps/site/dist/index.html", "<h1>Current</h1>\n");
    let args = ["check", "--suite", "cloud-site", "--executor", "local"];
    success(fixture.xtask(&args));
    fixture.write("apps/site/source.html", "<h1>Changed</h1>\n");
    failure(
        fixture.run("npm", &["run", "site:browser"]),
        "site output stale",
    );
    failure(fixture.xtask(&args), "npm run site:browser");
    fixture.write("apps/site/dist/index.html", "<h1>Changed</h1>\n");
    success(fixture.xtask(&args));
    fs::remove_file(fixture.root().join("apps/site/dist/index.html")).unwrap();
    failure(
        fixture.run("npm", &["run", "site:browser"]),
        "site output missing",
    );
    failure(fixture.xtask(&args), "npm run site:browser");
}

#[test]
fn site_cleanup_lists_supported_pages_until_the_last_short_page() {
    let fixture = tempdir().unwrap();
    let output_path = fixture.path().join("github-output");
    let cleanup = fs::read_to_string(repository().join("scripts/cloud/site/cleanup.sh")).unwrap();
    let stub = r#"
curl() {
  local output_file request_url
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --output) output_file="$2"; shift ;;
      https://*) request_url="$1" ;;
    esac
    shift
  done
  case "$request_url" in
    *'/deployments?per_page=25&page=1')
      jq -n '{success:true, result:[range(25) | {id:.}]}' > "$output_file"
      echo 200 ;;
    *'/deployments?per_page=25&page=2')
      echo '{"success":true,"result":[{"id":"preview","deployment_trigger":{"metadata":{"branch":"pr-42"}}}]}' > "$output_file"
      echo 200 ;;
    *'/deployments/preview?force=true')
      echo '{"success":true}' > "$output_file"
      echo 200 ;;
    *)
      echo '{"success":false,"errors":[{"message":"Invalid list options provided"}]}' > "$output_file"
      echo 400 ;;
  esac
}
"#;
    let result = Command::new("bash")
        .args(["-euc", &format!("{stub}\n{cleanup}")])
        .env("CLOUDFLARE_ACCOUNT_ID", "test-account")
        .env("CLOUDFLARE_API_TOKEN", "test-token")
        .env("CLOUDFLARE_PROJECT_NAME", "mokly-site")
        .env("GITHUB_OUTPUT", &output_path)
        .env("PREVIEW_BRANCH", "pr-42")
        .output()
        .unwrap();
    success(result);
    assert_eq!(
        fs::read_to_string(output_path).unwrap(),
        "status=deleted: removed 1 matching branch deployment(s)\n"
    );
}

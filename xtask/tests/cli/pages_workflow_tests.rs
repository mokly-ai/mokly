//! Cloudflare Pages credentials and static preview artifact handoff.

use std::fs;
use std::os::unix::fs::symlink;
use std::process::Command;

use serde_json::{Value, json};
use tempfile::tempdir;

use super::support::{failure, repository, success};

const WORKFLOWS: [(&str, &str); 2] = [
    ("site.yml", "site-pages-preview"),
    ("preview.yml", "mokly-pages-preview"),
];
const TOKEN: &str = "${{ secrets.CLOUDFLARE_PAGES_API_TOKEN }}";

/// The jobs of each workflow that may read the Pages token, with their event.
fn token_jobs(file: &str) -> Vec<(&'static str, &'static str)> {
    let mut jobs = vec![
        ("deploy-main", "push"),
        ("deploy-pr", "pull_request_target"),
        ("close-pr", "pull_request_target"),
    ];
    if file == "preview.yml" {
        jobs.extend([
            ("app-pages", "pull_request_target"),
            ("app-pages-cleanup", "pull_request_target"),
        ]);
    }
    jobs
}

fn workflow(file: &str) -> Value {
    let source = fs::read_to_string(repository().join(".github/workflows").join(file)).unwrap();
    serde_saphyr::from_str(&source).unwrap()
}

fn steps(job: &Value) -> &[Value] {
    job["steps"].as_array().unwrap()
}

fn uses_action(step: &Value, action: &str) -> bool {
    step["uses"]
        .as_str()
        .and_then(|uses| uses.split_once('@'))
        .is_some_and(|(name, _)| name == action)
}

#[test]
fn pages_token_is_used_only_by_environment_deployments_on_main() {
    for (file, _) in WORKFLOWS {
        let source = workflow(file);
        assert!(source["on"].get("pull_request").is_none(), "{file}");
        assert_eq!(source["on"]["push"]["branches"], json!(["main"]), "{file}");
        assert_eq!(
            source["on"]["pull_request_target"]["branches"],
            json!(["main"]),
            "{file}"
        );
        assert!(!source.to_string().contains("secrets.CLOUDFLARE_API_TOKEN"));
        assert!(!source["env"].to_string().contains("secrets."));

        let jobs = source["jobs"].as_object().unwrap();
        for (name, job) in jobs {
            let reads_token = job
                .to_string()
                .contains("secrets.CLOUDFLARE_PAGES_API_TOKEN");
            assert_eq!(
                reads_token,
                token_jobs(file).iter().any(|(job, _)| job == name),
                "{file}/{name}"
            );
            assert_eq!(
                job["environment"] == "cloudflare-pages",
                reads_token,
                "{file}/{name}"
            );
            assert!(
                !job["env"]
                    .to_string()
                    .contains("secrets.CLOUDFLARE_PAGES_API_TOKEN")
            );
        }
        for (name, event) in token_jobs(file) {
            let job = &jobs[name];
            let condition = job["if"].as_str().unwrap();
            assert!(
                condition.contains(&format!("github.event_name == '{event}'")),
                "{file}/{name}"
            );
            let token_steps = steps(job).iter().filter(|step| {
                step.to_string()
                    .contains("secrets.CLOUDFLARE_PAGES_API_TOKEN")
            });
            for step in token_steps {
                assert_eq!(step["env"]["CLOUDFLARE_API_TOKEN"], TOKEN, "{file}/{name}");
            }
        }
    }
}

#[test]
fn pages_pr_build_checks_out_the_head_without_secrets_or_caches() {
    for (file, artifact) in WORKFLOWS {
        let source = workflow(file);
        let job = &source["jobs"]["build-pr"];
        assert_eq!(job["permissions"], json!({"contents": "read"}), "{file}");
        assert!(job["environment"].is_null(), "{file}");
        assert!(!job.to_string().contains("secrets."), "{file}");

        let checkout = steps(job)
            .iter()
            .find(|step| uses_action(step, "actions/checkout"))
            .unwrap();
        assert_eq!(
            checkout["with"]["ref"], "${{ github.event.pull_request.head.sha }}",
            "{file}"
        );
        assert_eq!(checkout["with"]["persist-credentials"], false, "{file}");
        let node = steps(job)
            .iter()
            .find(|step| uses_action(step, "actions/setup-node"))
            .unwrap();
        assert_eq!(node["with"]["package-manager-cache"], false, "{file}");
        assert!(node["with"]["cache"].is_null(), "{file}");
        for step in steps(job) {
            assert!(!uses_action(step, "actions/cache"), "{file}");
            assert!(!uses_action(step, "Swatinem/rust-cache"), "{file}");
        }
        let upload = steps(job)
            .iter()
            .find(|step| uses_action(step, "actions/upload-artifact"))
            .unwrap();
        assert_eq!(upload["with"]["name"], artifact, "{file}");
        assert_eq!(upload["with"]["if-no-files-found"], "error", "{file}");
    }
}

#[test]
fn pages_pr_deploy_uses_main_and_keeps_the_artifact_outside_the_checkout() {
    for (file, artifact) in WORKFLOWS {
        let source = workflow(file);
        let jobs = &source["jobs"];
        for name in ["deploy-pr", "close-pr"] {
            let checkouts: Vec<_> = steps(&jobs[name])
                .iter()
                .filter(|step| uses_action(step, "actions/checkout"))
                .collect();
            assert_eq!(checkouts.len(), 1, "{file}/{name}");
            assert_eq!(checkouts[0]["with"]["ref"], "main", "{file}/{name}");
            assert!(
                checkouts[0]["with"]["repository"].is_null(),
                "{file}/{name}"
            );
            assert_eq!(
                checkouts[0]["with"]["persist-credentials"], false,
                "{file}/{name}"
            );
        }

        let deploy = &jobs["deploy-pr"];
        assert_eq!(deploy["needs"], json!(["build-pr"]), "{file}");
        let steps = steps(deploy);
        let install = steps
            .iter()
            .position(|step| step["run"] == "npm ci")
            .unwrap();
        let download = steps
            .iter()
            .position(|step| uses_action(step, "actions/download-artifact"))
            .unwrap();
        assert!(install < download, "{file}");
        assert_eq!(steps[download]["with"]["name"], artifact, "{file}");
        assert_eq!(
            steps[download]["with"]["path"],
            format!("${{{{ runner.temp }}}}/{artifact}"),
            "{file}"
        );
        assert!(steps[download]["with"]["run-id"].is_null(), "{file}");
        let deploy_index = steps
            .iter()
            .position(|step| {
                step["run"]
                    .as_str()
                    .is_some_and(|run| run.contains("npx --no-install wrangler pages deploy"))
            })
            .unwrap();
        assert!(download < deploy_index, "{file}");
        assert_eq!(
            steps[deploy_index]["env"]["PREVIEW_BRANCH"],
            "pr-${{ github.event.pull_request.number }}",
            "{file}"
        );
        assert_eq!(
            steps[deploy_index]["if"], "needs.build-pr.result == 'success'",
            "{file}"
        );
        assert_eq!(
            steps[deploy_index]["working-directory"].as_str(),
            (file == "site.yml").then_some("apps/site"),
            "{file}"
        );
    }
}

#[test]
fn pages_pr_deploy_rejects_worker_code_and_links_in_the_artifact() {
    for (file, artifact) in WORKFLOWS {
        let source = workflow(file);
        let upload = steps(&source["jobs"]["deploy-pr"])
            .iter()
            .filter_map(|step| step["run"].as_str())
            .find(|run| run.contains("npx --no-install wrangler pages deploy"))
            .unwrap();
        let runner_temp = tempdir().unwrap();
        let preview = runner_temp.path().join(artifact);
        fs::create_dir(&preview).unwrap();
        let index = preview.join("index.html");
        fs::write(&index, "<h1>Preview</h1>").unwrap();
        let checked_deploy = |script: &str| {
            Command::new("bash")
                .args(["-euc", script])
                .env("RUNNER_TEMP", runner_temp.path())
                .env("PREVIEW_BRANCH", "pr-42")
                .env("PREVIEW_SHA", "preview-revision")
                .env("GITHUB_OUTPUT", "/dev/null")
                .env("CLOUDFLARE_PROJECT_NAME", "test-project")
                .output()
                .unwrap()
        };
        let stubbed_deploy = format!(
            "npx() {{\n  test \"$*\" = \"--no-install wrangler pages deploy $RUNNER_TEMP/{artifact} --project-name test-project --branch pr-42 --commit-hash preview-revision\"\n  echo 'deployed static files'\n}}\n{upload}"
        );
        assert!(success(checked_deploy(&stubbed_deploy)).contains("deployed static files"));
        let worker = preview.join("_worker.js");
        fs::write(&worker, "export default {};").unwrap();
        failure(
            checked_deploy(&stubbed_deploy),
            "must contain only static files",
        );
        fs::remove_file(worker).unwrap();
        symlink(&index, preview.join("linked.html")).unwrap();
        failure(
            checked_deploy(&stubbed_deploy),
            "must contain only static files",
        );
    }
}

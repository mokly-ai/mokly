//! The PR app build reaches Pages only through a trusted main job, before the
//! release, and the deploy publishes only a static build made for the preview.

use std::fs;
use std::os::unix::fs::symlink;
use std::path::PathBuf;

use serde_json::{Value, json};

use super::support::{named_step, resolve, run_step, step_env, stub, workflow, workspace};

const REVISION: &str = "0123456789abcdef0123456789abcdef01234567";

fn uses_action(step: &Value, action: &str) -> bool {
    step["uses"]
        .as_str()
        .and_then(|uses| uses.split_once('@'))
        .is_some_and(|(name, _)| name == action)
}

fn configuration(api: &str, app: &str, revision: &str) -> String {
    json!({
        "apiOrigin": api,
        "appOrigin": app,
        "catalogueBaseDomain": "catalogues.net",
        "revision": revision
    })
    .to_string()
}

#[test]
fn app_pages_deploy_runs_only_main_code_before_the_release() {
    let source = workflow();
    let jobs = &source["jobs"];
    let deploy = &jobs["app-pages"];
    assert_eq!(deploy["needs"], json!(["prepare", "build"]));
    assert_eq!(deploy["permissions"], json!({"contents": "read"}));
    let condition = deploy["if"].as_str().unwrap();
    for guard in [
        "github.event_name == 'pull_request_target'",
        "github.event.pull_request.head.repo.full_name == github.repository",
        "vars.MKC_CLOUD_CUTOVER_ENABLED == 'true'",
        "needs.prepare.outputs.action == 'deploy'",
    ] {
        assert!(condition.contains(guard), "{guard}");
    }
    let steps = deploy["steps"].as_array().unwrap();
    let checkouts: Vec<_> = steps
        .iter()
        .filter(|step| uses_action(step, "actions/checkout"))
        .collect();
    assert_eq!(checkouts.len(), 1);
    assert_eq!(checkouts[0]["with"]["ref"], "main");
    assert_eq!(checkouts[0]["with"]["persist-credentials"], false);
    assert!(checkouts[0]["with"]["repository"].is_null());
    assert!(checkouts[0]["with"]["path"].is_null());
    for step in steps {
        assert!(!uses_action(step, "actions/cache"));
        assert!(step["with"]["cache"].is_null());
    }
    let install = steps
        .iter()
        .position(|step| step["run"] == "npm ci")
        .unwrap();
    let download = steps
        .iter()
        .position(|step| uses_action(step, "actions/download-artifact"))
        .unwrap();
    assert!(install < download);
    assert_eq!(steps[download]["with"]["name"], "app-pages-build");
    assert_eq!(
        steps[download]["with"]["path"],
        "${{ runner.temp }}/app-pages-build"
    );
    assert!(steps[download]["with"]["run-id"].is_null());

    let upload = jobs["build"]["steps"]
        .as_array()
        .unwrap()
        .iter()
        .find(|step| step["with"]["name"] == "app-pages-build")
        .unwrap();
    assert_eq!(
        upload["with"]["path"],
        "source/.context/app/${{ needs.prepare.outputs.environment }}"
    );
    assert_eq!(upload["with"]["if-no-files-found"], "error");

    let release = &jobs["release"];
    assert!(
        release["needs"]
            .as_array()
            .unwrap()
            .contains(&json!("app-pages"))
    );
    for name in [
        "Download the unprivileged image",
        "Push workloads and deploy preview",
    ] {
        let condition = named_step(release, name)["if"].as_str().unwrap();
        assert!(
            condition.contains("needs.app-pages.result == 'success'"),
            "{name}"
        );
    }
}

#[test]
fn app_pages_deploy_publishes_only_a_static_build_made_for_the_preview() {
    let source = workflow();
    let job = &source["jobs"]["app-pages"];
    let workspace = workspace();
    let root = workspace.path();
    let runner = root.join("runner");
    let download = job["steps"]
        .as_array()
        .unwrap()
        .iter()
        .find(|step| uses_action(step, "actions/download-artifact"))
        .unwrap();
    let build = PathBuf::from(resolve(
        download["with"]["path"].as_str().unwrap(),
        &[("runner.temp", runner.to_str().unwrap())],
    ));
    let deploy = named_step(job, "Deploy the app build to its Pages branch");
    let mut env = step_env(
        deploy,
        &[
            ("vars.CLOUDFLARE_ACCOUNT_ID", "test-account"),
            ("secrets.CLOUDFLARE_PAGES_API_TOKEN", "test-token"),
            ("vars.MKC_DOMAIN", "example.com"),
            ("needs.prepare.outputs.revision", REVISION),
            ("needs.prepare.outputs.environment", "preview-pr-42"),
        ],
    );
    let log = root.join("wrangler.log");
    env.push(("RUNNER_TEMP".into(), runner.display().to_string()));
    env.push(("WRANGLER_LOG".into(), log.display().to_string()));
    stub(root, "npx", "printf '%s\\n' \"$*\" >> \"$WRANGLER_LOG\"\n");
    fs::create_dir_all(&build).unwrap();
    fs::write(build.join("index.html"), "<h1>App</h1>").unwrap();
    let preview = configuration(
        "https://pr-42.preview.api.example.com",
        "https://pr-42.preview.example.com",
        REVISION,
    );
    fs::write(build.join("build-config.json"), &preview).unwrap();

    let output = run_step(deploy, root, &env);
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(
        fs::read_to_string(&log).unwrap(),
        format!(
            "--no-install wrangler pages deploy {} --project-name mokly-app-preview --branch pr-42 --commit-hash {REVISION}\n",
            build.display()
        )
    );
    fs::remove_file(&log).unwrap();

    let rejected = |diagnostic: &str| {
        let output = run_step(deploy, root, &env);
        let stderr = String::from_utf8_lossy(&output.stderr);
        assert!(!output.status.success(), "{diagnostic}: {stderr}");
        assert!(stderr.contains(diagnostic), "{diagnostic}: {stderr}");
        assert!(!log.exists(), "{diagnostic}");
    };
    fs::write(build.join("_worker.js"), "export default {};").unwrap();
    rejected("must contain only static files");
    fs::remove_file(build.join("_worker.js")).unwrap();
    symlink(build.join("index.html"), build.join("linked.html")).unwrap();
    rejected("must contain only static files");
    fs::remove_file(build.join("linked.html")).unwrap();
    let main_preview = configuration(
        "https://br-main.preview.api.example.com",
        "https://br-main.preview.example.com",
        REVISION,
    );
    fs::write(build.join("build-config.json"), main_preview).unwrap();
    rejected("does not name this preview's apiOrigin, appOrigin");
    let older = configuration(
        "https://pr-42.preview.api.example.com",
        "https://pr-42.preview.example.com",
        &"f".repeat(40),
    );
    fs::write(build.join("build-config.json"), older).unwrap();
    rejected("does not name this preview's revision");
}

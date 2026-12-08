//! Destroy removes the PR's app builds from Pages or fails, and the final
//! comment reports a kept app build only after a failed release.

use std::fs;

use serde_json::json;

use super::support::{named_step, run_step, step_env, stub, workflow, workspace};

/// A Cloudflare deployments API with two pages; `FAILED_DELETE` names the one
/// deployment whose delete the API refuses.
const CLOUDFLARE: &str = r#"output_file= request_url= method=GET
while [[ $# -gt 0 ]]; do
  case "$1" in
    --output) output_file="$2"; shift ;;
    --request) method="$2"; shift ;;
    https://*) request_url="$1" ;;
  esac
  shift
done
echo "$method $request_url" >> "$CURL_LOG"
deployment() { printf '{"id":"%s","deployment_trigger":{"metadata":{"branch":"%s"}}}' "$1" "$2"; }
listed() { printf '{"success":true,"result_info":{"total_pages":2},"result":[%s,%s]}' "$1" "$2"; }
case "$request_url" in
  *'/deployments?per_page=25&page=1')
    listed "$(deployment first pr-42)" "$(deployment main main-preview)" > "$output_file"; echo 200 ;;
  *'/deployments?per_page=25&page=2')
    listed "$(deployment second pr-42)" "$(deployment other pr-420)" > "$output_file"; echo 200 ;;
  *"/deployments/$FAILED_DELETE?force=true")
    echo '{"success":false,"errors":[{"message":"denied"}]}' > "$output_file"; echo 403 ;;
  *'?force=true')
    echo '{"success":true}' > "$output_file"; echo 200 ;;
  *)
    echo '{"success":false,"errors":[{"message":"unexpected request"}]}' > "$output_file"; echo 400 ;;
esac
"#;

#[test]
fn app_pages_cleanup_deletes_every_pr_branch_deployment_or_fails() {
    let source = workflow();
    let job = &source["jobs"]["app-pages-cleanup"];
    assert_eq!(job["needs"], json!(["prepare"]));
    let condition = job["if"].as_str().unwrap();
    assert!(condition.contains("needs.prepare.outputs.action == 'destroy'"));
    assert!(
        condition.contains("github.event.pull_request.head.repo.full_name == github.repository")
    );
    let cleanup = named_step(job, "Delete the PR branch deployments");
    let require = named_step(job, "Require that no branch deployment remains");
    let api = "https://api.cloudflare.com/client/v4/accounts/test-account/pages/projects/mokly-app-preview/deployments";
    for (refused, status, passed) in [
        ("", "deleted: removed 2 matching branch deployment(s)", true),
        (
            "second",
            "retained: failed to delete 1 Cloudflare deployment(s); deleted 1",
            false,
        ),
    ] {
        let workspace = workspace();
        let root = workspace.path();
        stub(root, "curl", CLOUDFLARE);
        let output_file = root.join("github-output");
        fs::write(&output_file, "").unwrap();
        let mut env = step_env(
            cleanup,
            &[
                ("vars.CLOUDFLARE_ACCOUNT_ID", "test-account"),
                ("secrets.CLOUDFLARE_PAGES_API_TOKEN", "test-token"),
                ("github.event.pull_request.number", "42"),
            ],
        );
        env.extend([
            ("GITHUB_OUTPUT".into(), output_file.display().to_string()),
            (
                "CURL_LOG".into(),
                root.join("curl.log").display().to_string(),
            ),
            ("FAILED_DELETE".into(), refused.into()),
        ]);
        let output = run_step(cleanup, root, &env);
        assert!(output.status.success(), "{refused}");
        assert_eq!(
            fs::read_to_string(&output_file).unwrap(),
            format!("status={status}\n")
        );
        assert_eq!(
            fs::read_to_string(root.join("curl.log")).unwrap(),
            format!(
                "GET {api}?per_page=25&page=1\nGET {api}?per_page=25&page=2\nDELETE {api}/first?force=true\nDELETE {api}/second?force=true\n"
            )
        );
        let required = run_step(
            require,
            root,
            &step_env(require, &[("steps.cleanup.outputs.status", status)]),
        );
        assert_eq!(required.status.success(), passed, "{status}");
    }
}

/// Every outcome that the final comment step reads, as a skipped run.
const SKIPPED: [(&str, &str); 8] = [
    ("steps.deploy.outcome", "skipped"),
    ("steps.evidence.outcome", "skipped"),
    ("needs.capture.result", "skipped"),
    ("steps.seed.outcome", "skipped"),
    ("steps.seed_evidence.outcome", "skipped"),
    ("steps.destroy.outcome", "skipped"),
    ("needs.app-pages.result", "skipped"),
    ("needs.app-pages-cleanup.result", "skipped"),
];

const FAILED: &str = "Checks failed. Open the run for details.";

/// One run of the final comment step and the comment it must write.
struct Case {
    action: &'static str,
    /// The outcomes that differ from a skipped run.
    outcomes: &'static [(&'static str, &'static str)],
    status: &'static str,
    reports_kept_build: bool,
}

const CASES: [Case; 5] = [
    Case {
        action: "deploy",
        outcomes: &[
            ("needs.capture.result", "success"),
            ("needs.app-pages.result", "success"),
            ("steps.deploy.outcome", "failure"),
        ],
        status: FAILED,
        reports_kept_build: true,
    },
    Case {
        action: "deploy",
        outcomes: &[
            ("needs.capture.result", "success"),
            ("needs.app-pages.result", "failure"),
        ],
        status: FAILED,
        reports_kept_build: false,
    },
    Case {
        action: "deploy",
        outcomes: &[
            ("needs.capture.result", "success"),
            ("needs.app-pages.result", "success"),
            ("steps.deploy.outcome", "success"),
            ("steps.evidence.outcome", "success"),
            ("steps.seed.outcome", "failure"),
        ],
        status: FAILED,
        reports_kept_build: false,
    },
    Case {
        action: "destroy",
        outcomes: &[
            ("steps.destroy.outcome", "success"),
            ("needs.app-pages-cleanup.result", "failure"),
        ],
        status: "Cleanup failed. Rerun the workflow.",
        reports_kept_build: false,
    },
    Case {
        action: "destroy",
        outcomes: &[
            ("steps.destroy.outcome", "success"),
            ("needs.app-pages-cleanup.result", "success"),
        ],
        status: "Preview removed",
        reports_kept_build: false,
    },
];

#[test]
fn final_comment_reports_a_kept_app_build_only_after_a_failed_release() {
    let source = workflow();
    let release = &source["jobs"]["release"];
    let step = named_step(release, "Prepare final comment");
    let job_inputs = [
        ("ENVIRONMENT", "preview-pr-42"),
        ("MKC_REVISION", "0123456789abcdef0123456789abcdef01234567"),
        ("MKC_DOMAIN", "example.com"),
        ("MKC_CATALOGUE_BASE_DOMAIN", "catalogues.net"),
        (
            "PREVIEW_RUN_URL",
            "https://github.com/mokly-ai/mokly/actions/runs/7",
        ),
    ];
    for (name, _) in job_inputs {
        assert!(release["env"][name].is_string(), "{name}");
    }
    assert!(release["env"]["PREVIEW_ACTION"].is_string());
    let kept = "- App build: newer than the API until the next push";
    for case in CASES {
        let values: Vec<(&str, &str)> = SKIPPED
            .iter()
            .map(|&(name, skipped)| {
                let outcome = case.outcomes.iter().find(|(changed, _)| *changed == name);
                (name, outcome.map_or(skipped, |&(_, value)| value))
            })
            .collect();
        let mut env = step_env(step, &values);
        env.extend(job_inputs.map(|(name, value)| (name.to_owned(), value.to_owned())));
        env.push(("PREVIEW_ACTION".into(), case.action.into()));
        let workspace = workspace();
        let output = run_step(step, workspace.path(), &env);
        let label = format!("{} {:?}", case.action, case.outcomes);
        assert!(
            output.status.success(),
            "{label}: {}",
            String::from_utf8_lossy(&output.stderr)
        );
        let body =
            fs::read_to_string(workspace.path().join(".context/preview-comment.md")).unwrap();
        assert!(
            body.contains(&format!("Status: **{}**", case.status)),
            "{label}: {body}"
        );
        assert_eq!(
            body.lines().any(|line| line == kept),
            case.reports_kept_build,
            "{label}: {body}"
        );
    }
}

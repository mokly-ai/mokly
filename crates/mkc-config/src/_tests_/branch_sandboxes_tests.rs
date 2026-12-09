//! Optional branch sandbox group presence, bounds, its own deployment ID and safe error keys.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::collections::HashMap;
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::branch_sandboxes::{BranchSandboxConfigProvider, BranchSandboxEnvironmentConfig};
use crate::settings::{EnvironmentMock, Error};

fn config(values: Vec<(&'static str, String)>) -> BranchSandboxEnvironmentConfig {
    let values: HashMap<_, _> = values.into_iter().collect();
    BranchSandboxEnvironmentConfig {
        environment: Arc::new(Unimock::new(
            EnvironmentMock::get
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| values.get(key).cloned())),
        )),
    }
}

fn complete() -> Vec<(&'static str, String)> {
    vec![
        ("MKC_E2B_API_KEY", "secret-api-key".into()),
        ("MKC_E2B_BRANCH_TEMPLATE", "branch-v1".into()),
        (
            "MKC_E2B_BRANCH_DEPLOYMENT_ID",
            "main-preview-branches".into(),
        ),
    ]
}

#[test]
fn a_missing_group_disables_branch_sandboxes_and_every_partial_group_fails() {
    assert!(matches!(config(vec![]).load(true), Ok(None)));
    let builds_only = vec![
        ("MKC_E2B_API_KEY", "secret-api-key".into()),
        ("MKC_E2B_DEPLOYMENT_ID", "main-preview".into()),
    ];
    assert!(
        matches!(config(builds_only).load(true), Ok(None)),
        "the shared key alone"
    );
    for (bits, key) in [
        (0b010, "MKC_E2B_API_KEY"),
        (0b100, "MKC_E2B_API_KEY"),
        (0b011, "MKC_E2B_BRANCH_DEPLOYMENT_ID"),
        (0b101, "MKC_E2B_BRANCH_TEMPLATE"),
        (0b110, "MKC_E2B_API_KEY"),
    ] {
        let values = complete()
            .into_iter()
            .enumerate()
            .filter(|(index, _)| bits & (1 << index) != 0)
            .map(|(_, item)| item)
            .collect();
        assert!(
            matches!(config(values).load(true), Err(Error::Invalid(found)) if found == key),
            "group {bits:03b}"
        );
    }
    let per_process_only = vec![("MKC_BRANCH_SANDBOXES_PER_PROCESS", "4".into())];
    assert!(matches!(
        config(per_process_only).load(true),
        Err(Error::Invalid("MKC_E2B_API_KEY"))
    ));
    assert!(matches!(
        config(complete()).load(false),
        Err(Error::Invalid("MKC_GITHUB_APP_ID"))
    ));
}

#[test]
fn a_complete_group_uses_the_default_cap_and_its_own_deployment_id() {
    let mut values = complete();
    values.push(("MKC_E2B_DEPLOYMENT_ID", "main-preview".into()));
    let settings = config(values).load(true).unwrap().unwrap();
    assert_eq!(
        (
            settings.api_key.as_str(),
            settings.template.as_str(),
            settings.deployment_id.as_str(),
            settings.per_process
        ),
        ("secret-api-key", "branch-v1", "main-preview-branches", 4)
    );
    for (index, key) in [
        (0, "MKC_E2B_API_KEY"),
        (1, "MKC_E2B_BRANCH_TEMPLATE"),
        (2, "MKC_E2B_BRANCH_DEPLOYMENT_ID"),
    ] {
        let mut values = complete();
        values[index].1 = " padded".into();
        assert!(
            matches!(config(values).load(true), Err(Error::Invalid(found)) if found == key),
            "{key}"
        );
    }
    let mut shared = complete();
    shared.push(("MKC_E2B_DEPLOYMENT_ID", "main-preview-branches".into()));
    for values in [
        shared,
        vec![
            complete()[0].clone(),
            complete()[1].clone(),
            ("MKC_E2B_BRANCH_DEPLOYMENT_ID", "Main_Preview".into()),
        ],
    ] {
        assert!(matches!(
            config(values).load(true),
            Err(Error::Invalid("MKC_E2B_BRANCH_DEPLOYMENT_ID"))
        ));
    }
}

#[test]
fn the_process_cap_is_a_bounded_integer_and_errors_hide_values() {
    for (value, expected) in [("1", 1), ("16", 16)] {
        let mut values = complete();
        values.push(("MKC_BRANCH_SANDBOXES_PER_PROCESS", value.into()));
        assert_eq!(
            config(values).load(true).unwrap().unwrap().per_process,
            expected
        );
    }
    for value in ["0", "17", "-1", "1.5", "", "secret-value"] {
        let mut values = complete();
        values.push(("MKC_BRANCH_SANDBOXES_PER_PROCESS", value.into()));
        let error = config(values).load(true).err();
        assert!(
            matches!(
                error,
                Some(Error::Invalid("MKC_BRANCH_SANDBOXES_PER_PROCESS"))
            ),
            "{value:?}"
        );
        assert!(!format!("{error:?}").contains("secret-value"));
    }
}

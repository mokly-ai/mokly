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

/// The E2B key that the settings load passes to both groups.
const KEY: Option<&str> = Some("secret-api-key");
/// A build reference: the template ID and the UUID of one build.
const REFERENCE: &str = "branchtemplate:4f8b1c2a-9d3e-4a7b-b6c5-0e1f2a3b4c5d";

fn complete() -> Vec<(&'static str, String)> {
    vec![
        ("MKC_E2B_BRANCH_TEMPLATE", REFERENCE.into()),
        (
            "MKC_E2B_BRANCH_DEPLOYMENT_ID",
            "main-preview-branches".into(),
        ),
    ]
}

#[test]
fn a_missing_group_disables_branch_sandboxes_and_every_partial_group_fails() {
    assert!(matches!(config(vec![]).load(true, None), Ok(None)));
    let builds_only = vec![("MKC_E2B_DEPLOYMENT_ID", "main-preview".into())];
    assert!(
        matches!(config(builds_only).load(true, KEY), Ok(None)),
        "the shared key alone"
    );
    for (key, bits, expected) in [
        (None, 0b01, "MKC_E2B_API_KEY"),
        (None, 0b10, "MKC_E2B_API_KEY"),
        (KEY, 0b01, "MKC_E2B_BRANCH_DEPLOYMENT_ID"),
        (KEY, 0b10, "MKC_E2B_BRANCH_TEMPLATE"),
        (None, 0b11, "MKC_E2B_API_KEY"),
    ] {
        let values = complete()
            .into_iter()
            .enumerate()
            .filter(|(index, _)| bits & (1 << index) != 0)
            .map(|(_, item)| item)
            .collect();
        assert!(
            matches!(config(values).load(true, key), Err(Error::Invalid(found)) if found == expected),
            "key {key:?}, group {bits:02b}"
        );
    }
    let per_process_only = vec![("MKC_BRANCH_SANDBOXES_PER_PROCESS", "4".into())];
    assert!(matches!(
        config(per_process_only).load(true, None),
        Err(Error::Invalid("MKC_E2B_API_KEY"))
    ));
    assert!(matches!(
        config(complete()).load(false, KEY),
        Err(Error::Invalid("MKC_GITHUB_APP_ID"))
    ));
}

#[test]
fn a_complete_group_uses_the_default_cap_and_its_own_deployment_id() {
    let mut values = complete();
    values.push(("MKC_E2B_DEPLOYMENT_ID", "main-preview".into()));
    let settings = config(values).load(true, KEY).unwrap().unwrap();
    assert_eq!(
        (
            settings.api_key.as_str(),
            settings.template.as_str(),
            settings.deployment_id.as_str(),
            settings.per_process
        ),
        ("secret-api-key", REFERENCE, "main-preview-branches", 4)
    );
    assert!(matches!(
        config(complete()).load(true, Some(" padded")),
        Err(Error::Invalid("MKC_E2B_API_KEY"))
    ));
    for (index, key) in [
        (0, "MKC_E2B_BRANCH_TEMPLATE"),
        (1, "MKC_E2B_BRANCH_DEPLOYMENT_ID"),
    ] {
        let mut values = complete();
        values[index].1 = " padded".into();
        assert!(
            matches!(config(values).load(true, KEY), Err(Error::Invalid(found)) if found == key),
            "{key}"
        );
    }
    let mut shared = complete();
    shared.push(("MKC_E2B_DEPLOYMENT_ID", "main-preview-branches".into()));
    for values in [
        shared,
        vec![
            complete()[0].clone(),
            ("MKC_E2B_BRANCH_DEPLOYMENT_ID", "Main_Preview".into()),
        ],
    ] {
        assert!(matches!(
            config(values).load(true, KEY),
            Err(Error::Invalid("MKC_E2B_BRANCH_DEPLOYMENT_ID"))
        ));
    }
}

#[test]
fn the_template_must_name_one_build_by_its_lowercase_uuid() {
    for (form, template) in [
        ("a bare template ID", "branchtemplate"),
        ("a tag", "branchtemplate:default"),
        ("no template ID", ":4f8b1c2a-9d3e-4a7b-b6c5-0e1f2a3b4c5d"),
        (
            "a template ID with a hyphen",
            "branch-template:4f8b1c2a-9d3e-4a7b-b6c5-0e1f2a3b4c5d",
        ),
        (
            "an uppercase build ID",
            "branchtemplate:4F8B1C2A-9D3E-4A7B-B6C5-0E1F2A3B4C5D",
        ),
        ("a missing group", "branchtemplate:4f8b1c2a-9d3e-4a7b-b6c5"),
        (
            "a long last group",
            "branchtemplate:4f8b1c2a-9d3e-4a7b-b6c5-0e1f2a3b4c5d0",
        ),
        (
            "a letter that is not hex",
            "branchtemplate:4f8b1c2g-9d3e-4a7b-b6c5-0e1f2a3b4c5d",
        ),
    ] {
        let mut values = complete();
        values[0].1 = template.into();
        assert!(
            matches!(
                config(values).load(true, KEY),
                Err(Error::Invalid("MKC_E2B_BRANCH_TEMPLATE"))
            ),
            "{form}"
        );
    }
}

#[test]
fn the_process_cap_is_a_bounded_integer_and_errors_hide_values() {
    for (value, expected) in [("1", 1), ("16", 16)] {
        let mut values = complete();
        values.push(("MKC_BRANCH_SANDBOXES_PER_PROCESS", value.into()));
        assert_eq!(
            config(values).load(true, KEY).unwrap().unwrap().per_process,
            expected
        );
    }
    for value in ["0", "17", "-1", "1.5", "", "secret-value"] {
        let mut values = complete();
        values.push(("MKC_BRANCH_SANDBOXES_PER_PROCESS", value.into()));
        let error = config(values).load(true, KEY).err();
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

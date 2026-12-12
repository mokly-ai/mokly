//! API fields come from typed persistence records and optional integrations.

use mkc_auth::identity::Actor;
use mkc_auth::scopes::Scope;
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::integration::Integration;
use serde_json::{json, to_value};

use crate::platform::projection;

use super::support::{PROJECT, USER, project, user, workspace};

#[test]
fn optional_integrations_determine_github_fields() {
    for account in [None, Some("mokly-ai".to_owned())] {
        let integration = account.clone().map(|account| Integration { account });
        assert_eq!(
            projection::user(user(), integration.clone(), false).github_connected,
            account.is_some()
        );
    }
}

#[test]
fn approval_projection_reads_the_stored_policy() {
    let workspace = workspace();
    for required in [true, false] {
        let mut stored = project();
        stored.require_approval = required;
        assert_eq!(
            projection::project(
                stored,
                &workspace,
                Some(Role::Admin),
                false,
                false,
                &Actor::User(USER)
            )
            .require_approval,
            required
        );
    }
}

#[test]
fn project_projection_exposes_only_the_current_project_publishing_capability() {
    for (visibility, plan, role, allowed) in [
        (Visibility::Public, Plan::Free, None, true),
        (Visibility::Public, Plan::Team, None, true),
        (Visibility::Private, Plan::Free, Some(Role::Admin), false),
        (Visibility::Private, Plan::Team, Some(Role::Admin), true),
    ] {
        let mut workspace = workspace();
        workspace.plan = plan;
        let mut project = project();
        project.visibility = visibility;
        let view = projection::project(project, &workspace, role, false, false, &Actor::User(USER));
        assert_eq!(view.publishing_allowed, allowed);
    }
}

#[test]
fn project_key_build_request_capability_reflects_the_write_scope() {
    let workspace = workspace();
    let mut value = project();
    value.visibility = Visibility::Public;
    for (scope, allowed) in [(Scope::BuildsRead, false), (Scope::BuildsWrite, true)] {
        let actor = Actor::ProjectKey(PROJECT, [scope].into_iter().collect());
        let view = projection::project(value.clone(), &workspace, None, true, true, &actor);
        assert_eq!(view.can_request_builds, allowed);
        assert!(!view.can_admin);
    }
}

#[test]
fn project_projection_reports_agent_start_right_for_each_role() {
    let workspace = workspace();
    for (role, can_start) in [
        (Some(Role::Member), true),
        (Some(Role::Admin), true),
        (Some(Role::Owner), true),
        (Some(Role::Reviewer), false),
        (None, false),
    ] {
        let view = projection::project(
            project(),
            &workspace,
            role,
            false,
            false,
            &Actor::User(USER),
        );
        let body = to_value(view).unwrap();
        assert_eq!(body["canStartAgents"], json!(can_start), "{role:?}");
    }
}

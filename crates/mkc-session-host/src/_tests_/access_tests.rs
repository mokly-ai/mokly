//! One-use exchange and access checks with an injected store and clock.

#![allow(clippy::unwrap_used)]

use std::net::{Ipv4Addr, SocketAddr};
use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::{RuntimeMock, hash};
use mkc_domain::ids::{GrantId, OrganizationId, ProjectId, UserId};
use mkc_domain::values::{Role, Visibility};
use mkc_store_interface::connect_socket::{ConnectSocketsMock, SessionScreenRoute};
use mkc_store_interface::grant::{Grant, GrantsMock};
use mkc_store_interface::member::MembersMock;
use mkc_store_interface::project::{Project, ProjectsMock};
use mkc_store_interface::screen_grants::ScreenGrantsMock;
use mkc_store_interface::store::{Decision, StoreMock};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::access_error::AccessError;
use crate::capability::{ScreenCapabilities, ScreenCapability};

use super::{ScreenAccess, ScreenAccessService};

const BRANCH: Uuid = Uuid::from_u128(1);
const OTHER_BRANCH: Uuid = Uuid::from_u128(5);
const USER: UserId = UserId(Uuid::from_u128(2));
const PROJECT: ProjectId = ProjectId(Uuid::from_u128(3));
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(4));

fn now() -> DateTime<Utc> {
    "2026-12-04T12:00:00Z".parse().unwrap()
}

fn screen_access(store: Unimock) -> ScreenAccessService {
    ScreenAccessService {
        store: Arc::new(store),
        runtime: Arc::new(Unimock::new(
            RuntimeMock::now.each_call(matching!()).returns(now()),
        )),
        capabilities: ScreenCapabilities::new(&"1".repeat(64)).unwrap(),
    }
}

fn project() -> Project {
    Project {
        id: PROJECT,
        organization_id: WORKSPACE,
        name: "Widget".into(),
        slug: "widget".parse().unwrap(),
        repository: "example/widget".to_owned(),
        config_path: "mokly.config.json".to_owned(),
        visibility: Visibility::Public,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    }
}

#[test]
fn exchange_refuses_an_unconsumable_grant_for_its_branch_or_another_branch() {
    let grant = "a".repeat(64);
    let digest = hash(&grant);
    for branch in [BRANCH, OTHER_BRANCH] {
        let queries = Unimock::new((
            ScreenGrantsMock::screen_branch_project
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, audience| {
                    assert_eq!(audience, branch);
                    Ok(Some(PROJECT))
                })),
            ScreenGrantsMock::consume_screen_grant
                .some_call(matching!(_, _))
                .answers_arc(Arc::new({
                    let digest = digest.clone();
                    move |_, seen, audience| {
                        assert_eq!((seen, audience), (digest.as_str(), branch));
                        Ok(None)
                    }
                })),
        ));
        let service = screen_access(Unimock::new(
            StoreMock::transaction
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, work| {
                    assert_eq!(work.run(&mut queries.clone())?, Decision::Commit);
                    Ok(())
                })),
        ));
        assert!(matches!(
            service.exchange(branch, &grant),
            Err(AccessError::Unauthorized)
        ));
    }
}

#[test]
fn exchange_consumes_the_grant_but_refuses_a_reader_who_lost_membership() {
    let queries = Unimock::new((
        ScreenGrantsMock::screen_branch_project
            .some_call(matching!(&BRANCH))
            .returns(Ok(Some(PROJECT))),
        ScreenGrantsMock::consume_screen_grant
            .next_call(matching!(_, &BRANCH))
            .returns(Ok(Some(USER))),
        ProjectsMock::project
            .next_call(matching!(&PROJECT))
            .returns(Ok(Some(project()))),
        MembersMock::members
            .some_call(matching!(&WORKSPACE))
            .returns(Ok(Vec::new())),
        GrantsMock::grants
            .some_call(matching!(&PROJECT))
            .returns(Ok(Vec::new())),
    ));
    let service = screen_access(Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work| {
                assert_eq!(work.run(&mut queries.clone())?, Decision::Commit);
                Ok(())
            })),
    ));
    assert!(matches!(
        service.exchange(BRANCH, &"a".repeat(64)),
        Err(AccessError::Unauthorized)
    ));
}

#[test]
fn authorization_refuses_missing_bad_expired_and_wrong_branch_cookies() {
    let queries = Unimock::new(
        ScreenGrantsMock::screen_branch_project
            .each_call(matching!(&BRANCH))
            .answers(&|_, _| Ok(Some(PROJECT))),
    );
    let service = screen_access(Unimock::new(
        StoreMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, work| {
                assert_eq!(work.run(&mut queries.clone())?, Decision::Commit);
                Ok(())
            })),
    ));
    let expired = service.capabilities.sign(ScreenCapability {
        branch: BRANCH,
        user: USER,
        expires: now().timestamp(),
    });
    let wrong_branch = service.capabilities.sign(ScreenCapability {
        branch: OTHER_BRANCH,
        user: USER,
        expires: (now() + TimeDelta::minutes(5)).timestamp(),
    });
    for (case, cookie) in [
        ("missing", None),
        ("bad", Some("malformed.cookie")),
        ("expired", Some(expired.as_str())),
        ("wrong branch", Some(wrong_branch.as_str())),
    ] {
        assert!(
            matches!(
                service.authorize(BRANCH, cookie),
                Err(AccessError::Unauthorized)
            ),
            "{case}"
        );
    }
}

fn reviewer_grant() -> Grant {
    Grant {
        id: GrantId(Uuid::from_u128(8)),
        project_id: PROJECT,
        user_id: USER,
        role: Role::Reviewer,
        version: 1,
    }
}

#[test]
fn a_valid_grant_yields_a_cookie_that_routes_a_current_reviewer() {
    let route = SessionScreenRoute {
        link_id: Uuid::from_u128(7),
        address: SocketAddr::from((Ipv4Addr::LOCALHOST, 8090)),
    };
    let queries = Unimock::new((
        ScreenGrantsMock::screen_branch_project.each_call(matching!(&BRANCH)).answers(&|_, _| Ok(Some(PROJECT))),
        ScreenGrantsMock::consume_screen_grant.some_call(matching!(_, &BRANCH)).returns(Ok(Some(USER))),
        ProjectsMock::project.each_call(matching!(&PROJECT)).answers(&|_, _| Ok(Some(project()))),
        MembersMock::members.each_call(matching!(&WORKSPACE)).answers(&|_, _| Ok(Vec::new())),
        GrantsMock::grants.each_call(matching!(&PROJECT)).answers(&|_, _| Ok(vec![reviewer_grant()])),
        ConnectSocketsMock::find_session_screen_route
            .some_call(matching!((id, cutoff) if *id == BRANCH && *cutoff == now() - TimeDelta::seconds(90)))
            .returns(Ok(Some(route))),
    ));
    // The original stays here and drops after the service, so the clones in
    // the store's answers are gone when it verifies its calls.
    let (write, read) = (queries.clone(), queries.clone());
    let service = screen_access(Unimock::new((
        StoreMock::transaction
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work| {
                assert_eq!(work.run(&mut write.clone())?, Decision::Commit);
                Ok(())
            })),
        StoreMock::read
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work| {
                assert_eq!(work.run(&mut read.clone())?, Decision::Commit);
                Ok(())
            })),
    )));
    let signed = service.exchange(BRANCH, &"a".repeat(64));
    assert!(signed.is_ok(), "a current reviewer can exchange a grant");
    let signed = signed.unwrap();
    assert_eq!(
        service.capabilities.verify(&signed),
        Some(ScreenCapability {
            branch: BRANCH,
            user: USER,
            expires: (now() + TimeDelta::seconds(300)).timestamp(),
        })
    );
    assert_eq!(service.authorize(BRANCH, Some(&signed)).unwrap(), route);
}

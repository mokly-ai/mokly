//! The first refusal stays with its login ID and affects login selection.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_logins::agent_logins;
use mkc_store_interface::agent_logins::{AgentLogin, AgentLoginKind, AgentLoginRefusal, TurnLogin};
use uuid::Uuid;

use super::support::{
    AGENT, Fixture, PERSONAL, USER, WORKSPACE, WORKSPACE_OWNER, replacement, time, write,
};

#[test]
fn refusal_marks_the_exact_login_once_and_selection_skips_it_until_replaced() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let personal = write(PERSONAL, 5, AgentLoginKind::Subscription);
    let workspace = write(WORKSPACE_OWNER, 7, AgentLoginKind::Endpoint);
    let mark = |id| -> (Option<DateTime<Utc>>, Option<String>) {
        agent_logins::table
            .find(id)
            .select((agent_logins::refused_at, agent_logins::refusal))
            .first(&mut fixture.connection())
            .unwrap()
    };
    let candidates =
        || fixture.read(|queries| queries.turn_login_candidates(USER, WORKSPACE, AGENT));
    fixture.edit(|queries| {
        queries.save_agent_login(&personal)?;
        queries.save_agent_login(&workspace)?;
        queries.mark_agent_login_refused(Uuid::nil(), AgentLoginRefusal::Unauthorized, time(1))
    });
    assert_eq!(mark(personal.id), (None, None));
    assert_eq!(mark(workspace.id), (None, None));

    fixture.edit(|queries| {
        queries.mark_agent_login_refused(personal.id, AgentLoginRefusal::Unauthorized, time(2))?;
        queries.mark_agent_login_refused(personal.id, AgentLoginRefusal::RefreshRejected, time(3))
    });
    assert_eq!(
        mark(personal.id),
        (Some(time(2)), Some("unauthorized".into()))
    );
    let logins = candidates();
    assert_eq!(
        logins.personal,
        Some(AgentLogin {
            id: personal.id,
            kind: AgentLoginKind::Subscription,
            refused: true,
        })
    );
    assert_eq!(
        logins.select(),
        TurnLogin::Workspace(AgentLogin {
            id: workspace.id,
            kind: AgentLoginKind::Endpoint,
            refused: false,
        })
    );

    fixture.edit(|queries| {
        queries.mark_agent_login_refused(workspace.id, AgentLoginRefusal::RefreshRejected, time(4))
    });
    assert_eq!(
        mark(workspace.id),
        (Some(time(4)), Some("refresh-rejected".into()))
    );
    assert_eq!(candidates().select(), TurnLogin::MoklyCredits);

    let replaced = replacement();
    fixture.edit(|queries| queries.save_agent_login(&replaced));
    fixture.edit(|queries| {
        queries.mark_agent_login_refused(personal.id, AgentLoginRefusal::Unauthorized, time(5))
    });
    assert_eq!(mark(replaced.id), (None, None));
    assert_eq!(
        candidates().select(),
        TurnLogin::Personal(AgentLogin {
            id: replaced.id,
            kind: AgentLoginKind::Endpoint,
            refused: false,
        })
    );
    fixture.edit(|queries| queries.delete_agent_login(PERSONAL, AGENT));
    assert_eq!(fixture.login(PERSONAL), None);
    assert_eq!(candidates().select(), TurnLogin::MoklyCredits);
}

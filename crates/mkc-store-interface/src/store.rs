//! Serializable transaction boundary; callbacks may be retried.

use std::result;

use internal_error::ErrorContract;

use crate::agent_credit_holds::AgentCreditHolds;
use crate::agent_logins::AgentLogins;
use crate::agent_overage_delivery::AgentOverageDelivery;
use crate::agent_receipt_projection::AgentReceiptProjection;
use crate::agent_runner_commands::AgentRunnerCommands;
use crate::agent_sandbox_intervals::AgentSandboxIntervals;
use crate::agent_sandbox_jobs::AgentSandboxJobs;
use crate::agent_sandboxes::AgentSandboxes;
use crate::agent_session_messages::AgentSessionMessages;
use crate::agent_sessions::AgentSessions;
use crate::agent_turns::AgentTurns;
use crate::agent_usage::AgentUsageQueries;
use crate::billing_checkout::BillingCheckoutSessions;
use crate::billing_customer::BillingCustomers;
use crate::billing_delivery::BillingDeliveries;
use crate::billing_seat_command::BillingSeatCommands;
use crate::billing_subscription::BillingSubscriptions;
use crate::blob::Blobs;
use crate::build::Builds;
use crate::build_check::BuildChecks;
use crate::build_grant::BuildUploadGrants;
use crate::build_history::BuildReads;
use crate::build_log::BuildLogs;
use crate::connect_code::ConnectCodes;
use crate::connect_link::ConnectLinks;
use crate::connect_replica::ConnectReplicas;
use crate::connect_retention::ConnectRetention;
use crate::connect_socket::ConnectSockets;
use crate::desktop_grant::DesktopGrants;
use crate::error::Result;
use crate::github_check::GitHubChecks;
use crate::github_delivery::GitHubDeliveries;
use crate::github_identity::GitHubIdentities;
use crate::github_installation::GitHubInstallations;
use crate::github_refs::GitHubRefs;
use crate::github_repository::GitHubRepositories;
use crate::github_retention::GitHubRetention;
use crate::github_token::GitHubTokens;
use crate::grant::Grants;
use crate::integration::Integrations;
use crate::magic_link::MagicLinks;
use crate::member::Members;
use crate::organization::Organizations;
use crate::project::Projects;
use crate::publication::Publications;
use crate::publication_event::PublicationEvents;
use crate::publication_screens::PublicationScreens;
use crate::rate_limit::RateLimits;
use crate::scoped_tokens::ScopedTokens;
use crate::screen_grants::ScreenGrants;
use crate::session::Sessions;
use crate::start_branch::StartBranches;
use crate::token::Tokens;
use crate::user::Users;
use crate::viewer::ViewerReads;

/// Maximum attempts in a serializable write, including the first attempt.
pub const TRANSACTION_ATTEMPTS: usize = 8;

/// All queries available inside one transaction.
pub trait Queries:
    Users
    + Organizations
    + BillingCustomers
    + BillingCheckoutSessions
    + BillingSubscriptions
    + BillingDeliveries
    + BillingSeatCommands
    + Members
    + Projects
    + Grants
    + Tokens
    + MagicLinks
    + DesktopGrants
    + ConnectCodes
    + ConnectLinks
    + ConnectReplicas
    + ConnectRetention
    + ConnectSockets
    + Sessions
    + RateLimits
    + Integrations
    + GitHubChecks
    + GitHubDeliveries
    + GitHubIdentities
    + GitHubInstallations
    + GitHubRefs
    + GitHubRepositories
    + GitHubRetention
    + GitHubTokens
    + Publications
    + Blobs
    + Builds
    + BuildReads
    + BuildChecks
    + BuildUploadGrants
    + BuildLogs
    + PublicationEvents
    + ViewerReads
    + PublicationScreens
    + AgentSessions
    + AgentSessionMessages
    + AgentSandboxes
    + AgentSandboxJobs
    + AgentSandboxIntervals
    + AgentRunnerCommands
    + AgentReceiptProjection
    + AgentUsageQueries
    + AgentCreditHolds
    + AgentOverageDelivery
    + AgentTurns
    + ScopedTokens
    + ScreenGrants
    + AgentLogins
    + StartBranches
{
    /// Run work under a savepoint on this transaction. Return a rolled-back work error inside
    /// the result. A transaction failure, such as a stale snapshot, is an outer error.
    fn savepoint(
        &mut self,
        work: &mut dyn FnMut(&mut dyn Queries) -> Result<()>,
    ) -> Result<Result<()>>;
}

impl Queries for unimock::Unimock {
    fn savepoint(
        &mut self,
        work: &mut dyn FnMut(&mut dyn Queries) -> Result<()>,
    ) -> Result<Result<()>> {
        Ok(work(self))
    }
}

/// Explicit outcome of query-only work; policy errors remain with the caller.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Decision {
    /// Commit the transaction.
    Commit,
    /// Roll back without retrying a caller-owned policy rejection.
    Rollback,
}

/// Query-only work that may be repeated after a serialization conflict.
pub trait Transaction {
    /// Execute against the connection owned by the store.
    fn run(&mut self, queries: &mut dyn Queries) -> Result<Decision>;
}

/// Borrowed closure adapter; runtime dependencies remain trait objects.
pub struct Callback<'a>(pub &'a mut dyn FnMut(&mut dyn Queries) -> Result<()>);

impl Transaction for Callback<'_> {
    fn run(&mut self, queries: &mut dyn Queries) -> Result<Decision> {
        self.0(queries)?;
        Ok(Decision::Commit)
    }
}

/// Service errors that distinguish policy refusals from store failures.
pub trait TransactionError: ErrorContract {
    /// Return a policy refusal as `Ok` or forward a store failure as `Err`.
    fn into_refusal(self) -> Result<Self>;
}

/// Run query work and return the value from the attempt that commits.
///
/// A policy refusal rolls back and returns its service error. The store handles
/// retries of store failures. The context describes a terminal store failure.
/// A store that returns success without an outcome produces an internal error.
#[track_caller]
pub fn run_transaction<T, E: TransactionError>(
    store: &dyn Store,
    context: &str,
    operation: &mut dyn FnMut(&mut dyn Queries) -> result::Result<T, E>,
) -> result::Result<T, E> {
    let mut work = PolicyCallback {
        operation,
        outcome: None,
    };
    if let Err(error) = store.transaction(&mut work) {
        return Err(E::internal_with(error, context));
    }
    match work.outcome {
        Some(outcome) => outcome,
        None => Err(E::internal(MissingOutcome)),
    }
}

struct PolicyCallback<'a, T, E> {
    operation: &'a mut dyn FnMut(&mut dyn Queries) -> result::Result<T, E>,
    outcome: Option<result::Result<T, E>>,
}

impl<T, E: TransactionError> Transaction for PolicyCallback<'_, T, E> {
    fn run(&mut self, queries: &mut dyn Queries) -> Result<Decision> {
        self.outcome = None;
        match (self.operation)(queries) {
            Ok(value) => {
                self.outcome = Some(Ok(value));
                Ok(Decision::Commit)
            }
            Err(error) => {
                self.outcome = Some(Err(error.into_refusal()?));
                Ok(Decision::Rollback)
            }
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-interface/store] store returned without a transaction outcome")]
struct MissingOutcome;

/// A transactional store. Callbacks must perform database work only.
///
/// A callback may run more than once. A value that it makes, such as an ID, a
/// time or a nonce, must not leave the database before the write commits: no
/// provider call, response or log may name it until then. So a retry may make
/// a new value.
#[unimock::unimock(api = StoreMock)]
pub trait Store: Send + Sync {
    /// Run atomically, retrying serialization conflicts up to eight attempts.
    fn transaction(&self, work: &mut dyn Transaction) -> Result<()>;
    /// Run read-only work at READ COMMITTED without locking session rows.
    fn read(&self, work: &mut dyn Transaction) -> Result<()>;
    /// Run once without BEGIN or retry; each statement commits independently.
    /// Callbacks must use one atomic statement and return `Decision::Commit`.
    fn autocommit(&self, work: &mut dyn Transaction) -> Result<()>;
}

#[cfg(test)]
#[path = "_tests_/store_tests.rs"]
mod tests;

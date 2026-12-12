//! The checks of records that their start or their job ended.

use mkc_store_interface::agent_sandboxes::SandboxEndCause;

use super::database::Fixture;
use super::records::Sandbox;

impl Fixture {
    /// Whether each record ended and its destroy job is done.
    pub(crate) fn settled(&self, sandboxes: &[Sandbox]) -> bool {
        sandboxes.iter().all(|sandbox| {
            let row = self.row(*sandbox);
            row.state == "ended" && row.job.is_none()
        })
    }

    /// Assert the end cause of the record, and its one `sandbox` event in each session.
    pub(crate) fn assert_ended(&self, sandbox: Sandbox, cause: &str, event: SandboxEndCause) {
        let number = sandbox.number;
        assert_eq!(
            self.row(sandbox).end_cause.as_deref(),
            Some(cause),
            "record {number}"
        );
        for session in sandbox.branch.sessions {
            assert_eq!(self.causes(session), [event], "record {number}: {cause}");
        }
    }
}

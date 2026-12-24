//! The background walk of the same generation replaces a classification walk.

use mokly_graph::closure::ClosureBuilder;
use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::head_validation::{ClosureFacts, DocumentChecks, ValidationRecorder};
use mokly_graph::head_walks::{WalkRecord, WalkStep};

use crate::validation_head::Head;

impl Head {
    /// Replay a background walk in walk order, through the current identities and the
    /// lexical observer, and keep it as this view's fact. A changed read declines it.
    pub(crate) fn replay_pass(
        &self,
        route: &str,
        key: Option<ContentIdentity>,
        pass: WalkRecord,
        builder: &dyn ClosureBuilder,
        checks: Option<DocumentChecks>,
    ) -> Option<ClosureFacts> {
        let recording = self.begin(route);
        for step in &pass.steps {
            match step {
                WalkStep::Read(kind, read, identity) => {
                    if recording.replay(*kind, read) != Some(*identity) {
                        return None;
                    }
                }
                WalkStep::Observe(path) => {
                    builder.observe(route, path);
                    recording.observe(path);
                }
            }
        }
        let closure = ClosureFacts {
            files: pass.closure.files,
            warnings: pass.closure.warnings,
            replay: Vec::new(),
        };
        self.finish(route, key, &closure, checks);
        Some(closure)
    }
}

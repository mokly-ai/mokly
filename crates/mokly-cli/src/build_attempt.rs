//! The outcome of one `build` or `publish` preparation beside its warnings, and the one
//! strict decision over them.

use mokly_catalogue::diagnostic::{LIVE_UNAVAILABLE, Warning};

use crate::build::{BuildError, BuildSummary, PreparedBuild};

/// Warnings that fail `--strict`. Base dependency and live fallback warnings only print.
pub(crate) fn strict_count(warnings: &[Warning]) -> usize {
    warnings
        .iter()
        .filter(|warning| !matches!(warning.code, "base-dependencies" | LIVE_UNAVAILABLE))
        .count()
}

/// The one strict decision of an attempt, over its complete warning list.
pub(crate) fn check_strict(strict: bool, warnings: &[Warning]) -> Result<(), BuildError> {
    if strict && strict_count(warnings) > 0 {
        return Err(BuildError::Strict {
            warnings: warnings.to_vec(),
        });
    }
    Ok(())
}

/// The preparation of one `build` or `publish` attempt. The warnings are beside the
/// outcome, so no failure can drop them.
pub struct BuildAttempt {
    /// The prepared build, or the failure that ended the preparation.
    pub outcome: Result<PreparedBuild, BuildError>,
    /// Every warning that the preparation gave, sorted and deduplicated.
    pub warnings: Vec<Warning>,
}

impl BuildAttempt {
    /// The counts and warnings of a validation that writes no output.
    pub fn summary(self, strict: bool) -> Result<BuildSummary, BuildError> {
        let prepared = self.outcome?;
        check_strict(strict, &self.warnings)?;
        Ok(BuildSummary {
            changes: prepared.changes,
            documents: prepared.documents,
            counts: prepared.counts,
            warnings: self.warnings,
        })
    }
}

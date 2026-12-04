//! Count the work of one alignment call.

use mokly_model::element_map::LookupBudget;
use mokly_model::element_map_memory::MemoryLimit;
use thiserror::Error;

/// Work units available to one public alignment call.
const WORK_BUDGET: u64 = 1 << 29;

/// An alignment could not produce a result.
#[derive(Clone, Copy, Debug, Eq, Error, PartialEq)]
pub enum AlignError {
    /// The alignment needs more than its work or memory budget.
    #[error("[mokly-element-match/align] lookup budget exceeded")]
    TooLarge,
    /// A checked map belongs to a different lookup budget.
    #[error("[mokly-element-match/align] both maps must use the supplied lookup budget")]
    BudgetMismatch,
}

impl From<MemoryLimit> for AlignError {
    fn from(_: MemoryLimit) -> Self {
        Self::TooLarge
    }
}

pub(super) struct Work {
    pub(super) memory: LookupBudget,
    limit: u64,
    spent: u64,
    #[cfg(test)]
    pub(super) scores: u64,
}

impl Work {
    /// Start a meter with the budget of a public alignment call.
    pub(super) fn new(memory: LookupBudget) -> Self {
        Self {
            memory,
            limit: WORK_BUDGET,
            spent: 0,
            #[cfg(test)]
            scores: 0,
        }
    }

    /// Start a meter with a test-specific budget.
    #[cfg(test)]
    pub(super) fn with_limit(limit: u64) -> Self {
        Self {
            limit,
            ..Self::new(LookupBudget::new())
        }
    }

    pub(super) fn spent(&self) -> u64 {
        self.spent
    }

    pub(super) fn charge(&mut self, units: usize) -> Result<(), AlignError> {
        self.debit(units as u64)
    }

    /// Charge the height of an index by its entry count.
    pub(super) fn lookup(&mut self, len: usize) -> Result<(), AlignError> {
        self.debit(levels(len))
    }

    /// Charge each sorted entry at the logarithmic rate for the array length.
    pub(super) fn sort(&mut self, len: usize) -> Result<(), AlignError> {
        self.debit(len as u64 * levels(len))
    }

    pub(super) fn score(&mut self) -> Result<(), AlignError> {
        self.charge(1)?;
        #[cfg(test)]
        {
            self.scores += 1;
        }
        Ok(())
    }

    fn debit(&mut self, units: u64) -> Result<(), AlignError> {
        if units > self.limit - self.spent() {
            return Err(AlignError::TooLarge);
        }
        self.spent += units;
        Ok(())
    }
}

fn levels(len: usize) -> u64 {
    u64::from(len.max(1).ilog2()) + 1
}

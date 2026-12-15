//! The caller selects where uncaptured comparison inputs are prepared.

/// Uncaptured reads follow the command's use of the shared render workers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum UncapturedPreparation {
    /// Build and publish have no foreground requests, so workers prepare these views.
    Workers,
    /// Serve workers also serve foreground requests, and base calls wait at an
    /// admission gate. Its calling thread prepares these views in order.
    Ordered,
}

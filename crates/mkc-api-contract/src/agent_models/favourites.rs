//! The favourites of an account: the answer of the read and the body of the save.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use super::views::AgentChoice;

/// The most favourites that an account keeps.
pub const MAX_AGENT_FAVOURITES: usize = 5;

/// The favourites in the order of the model menu. The save keeps the first of the entries
/// with the same model and effort, and then the first five. It does not check an entry
/// against the model list.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct AgentFavourites {
    pub favourites: Vec<AgentChoice>,
}

impl AgentFavourites {
    /// The list that a save keeps: the first of the entries with the same model and effort,
    /// and then the first five, in the order of the body.
    pub fn into_saved(self) -> Self {
        let mut favourites: Vec<AgentChoice> = Vec::with_capacity(MAX_AGENT_FAVOURITES);
        for entry in self.favourites {
            if favourites.len() == MAX_AGENT_FAVOURITES {
                break;
            }
            let repeated = favourites
                .iter()
                .any(|kept| kept.model == entry.model && kept.effort == entry.effort);
            if !repeated {
                favourites.push(entry);
            }
        }
        Self { favourites }
    }
}

#[cfg(test)]
#[path = "_tests_/favourites_tests.rs"]
mod favourites_tests;

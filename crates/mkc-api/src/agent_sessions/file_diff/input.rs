//! Parse the identity of a file in an agent turn.

use std::collections::HashMap;

use mkc_domain::ids::ProjectId;
use uuid::Uuid;

use crate::error::{ApiError, Result};

use super::super::input::path_id;

const MAX_INDEX: u64 = 9_007_199_254_740_991;

/// The file's position in the selected session turn's end event.
pub(crate) struct DiffTarget {
    /// The project that owns the session.
    pub(super) project: ProjectId,
    /// The session that owns the turn.
    pub(super) session: Uuid,
    /// The turn that reported the changed file.
    pub(super) turn: Uuid,
    /// The zero-based file index from the turn's end event.
    pub(super) index: u64,
}

impl DiffTarget {
    /// Read the path parameters. This route takes no body or query fields.
    pub(crate) fn parse(
        params: &HashMap<String, String>,
        body: &[u8],
        query: &str,
    ) -> Result<Self> {
        if !body.is_empty() || !query.is_empty() {
            return Err(ApiError::ValidationFailed);
        }
        let index = params
            .get("index")
            .filter(|value| value.bytes().all(|byte| byte.is_ascii_digit()))
            .and_then(|value| value.parse::<u64>().ok())
            .filter(|index| *index <= MAX_INDEX)
            .ok_or(ApiError::ValidationFailed)?;
        Ok(Self {
            project: path_id(params, "projectId")?.into(),
            session: path_id(params, "sessionId")?,
            turn: path_id(params, "turnId")?,
            index,
        })
    }
}

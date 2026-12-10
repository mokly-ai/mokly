//! Convert typed turn event payloads at the JSONB boundary. PostgreSQL rejects
//! NUL escapes in JSONB. Store those payloads as encoded JSON strings.

use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::error::{Error, ErrorResultExt, Result};

use super::row::InvalidRecord;

pub(super) fn encode(kind: &SessionEventKind) -> Result<(&'static str, String)> {
    let (tag, data) = match kind {
        SessionEventKind::Turn(payload) => ("turn", serde_json::to_string(payload)),
        SessionEventKind::Text(payload) => ("text", serde_json::to_string(payload)),
        SessionEventKind::Reply(payload) => ("reply", serde_json::to_string(payload)),
        SessionEventKind::Tool(payload) => ("tool", serde_json::to_string(payload)),
        SessionEventKind::Subagent(payload) => ("subagent", serde_json::to_string(payload)),
        SessionEventKind::TurnEnd(payload) => ("turn-end", serde_json::to_string(payload)),
        _ => return Err(Error::internal(InvalidRecord)),
    };
    let mut data = data.context("encode agent turn event data")?;
    if data.contains(r"\u0000") {
        data = serde_json::to_string(&data).context("preserve NUL in agent turn event data")?;
    }
    Ok((tag, data))
}

pub(super) fn decode(kind: &str, data: &str) -> Result<SessionEventKind> {
    let event = match kind {
        "turn" => serde_json::from_str(data).map(SessionEventKind::Turn),
        "text" => serde_json::from_str(data).map(SessionEventKind::Text),
        "reply" => serde_json::from_str(data).map(SessionEventKind::Reply),
        "tool" => serde_json::from_str(data).map(SessionEventKind::Tool),
        "subagent" => serde_json::from_str(data).map(SessionEventKind::Subagent),
        "turn-end" => serde_json::from_str(data).map(SessionEventKind::TurnEnd),
        _ => return Err(Error::internal(InvalidRecord)),
    };
    event.context("decode agent turn event data")
}

//! Pack each project's updates into valid Postgres notification payloads.

use std::collections::BTreeSet;

use mkc_domain::ids::ProjectId;
use mkc_live_interface::error::{ErrorResultExt, Result};
use mkc_live_interface::messages::PeerEvent;
use mkc_live_interface::presence::Participant;
use mkc_live_interface::relay::{InboundEvent, ProjectBatch, RelayMessage, TickBatch};
use uuid::Uuid;

use crate::pending_gaps::ProjectGap;

pub(super) const NOTICE_CHANNEL: &str = "mkc_live_notice";
pub(super) const RELAY_CHANNEL: &str = "mkc_live_relay";
const PAYLOAD_LIMIT: usize = 7_900;

/// Relay payloads and any dropped update to report for one tick.
pub(super) struct EncodedTick {
    /// The payloads to send in one transaction.
    pub(super) payloads: Vec<String>,
    /// The project and serialized byte length of the largest dropped update.
    pub(super) largest_dropped_update: Option<(ProjectId, usize)>,
    /// The replica and project of each dropped update.
    pub(super) dropped_projects: BTreeSet<ProjectGap>,
}

enum Part {
    Present(Box<Participant>),
    Event(PeerEvent),
    Left(Uuid),
    Sync,
}

impl Part {
    fn bytes(&self) -> Result<usize> {
        let json = match self {
            Self::Present(participant) => serde_json::to_vec(participant),
            Self::Event(event) => serde_json::to_vec(event),
            Self::Left(connection) => serde_json::to_vec(connection),
            Self::Sync => return Ok(0),
        };
        Ok(json.context("measure live relay update")?.len())
    }

    fn overhead(&self, updates: &ProjectBatch) -> usize {
        match self {
            Self::Present(_) if updates.present.is_empty() => r#","present":[]"#.len(),
            Self::Left(_) if updates.left.is_empty() => r#","left":[]"#.len(),
            Self::Event(_) if updates.events.is_empty() => 0,
            Self::Sync => r#","sync":true"#.len(),
            _ => 1,
        }
    }

    fn append(self, updates: &mut ProjectBatch) {
        match self {
            Self::Present(participant) => updates.present.push(*participant),
            Self::Event(event) => updates.events.push(event),
            Self::Left(connection) => updates.left.push(connection),
            Self::Sync => updates.sync = true,
        }
    }
}

pub(super) fn decode(channel: &str, payload: &str) -> serde_json::Result<Option<InboundEvent>> {
    match channel {
        NOTICE_CHANNEL => Ok(Some(InboundEvent::Notice(serde_json::from_str(payload)?))),
        RELAY_CHANNEL => Ok(Some(InboundEvent::Relay(serde_json::from_str(payload)?))),
        _ => Ok(None),
    }
}

pub(super) fn encode(batch: TickBatch) -> Result<EncodedTick> {
    let mut encoded = EncodedTick {
        payloads: Vec::new(),
        largest_dropped_update: None,
        dropped_projects: BTreeSet::new(),
    };
    for (project, updates) in batch.projects {
        let mut message = RelayMessage {
            replica: batch.replica,
            project,
            updates: ProjectBatch::default(),
            gap: false,
        };
        encode_project(&mut encoded, &mut message, updates)?;
    }
    Ok(encoded)
}

fn encode_project(
    encoded: &mut EncodedTick,
    message: &mut RelayMessage,
    updates: ProjectBatch,
) -> Result<()> {
    let empty = ProjectBatch::default();
    let envelope = serde_json::to_vec(message)
        .context("measure live relay envelope")?
        .len();
    let mut message_bytes = envelope;
    let mut suffix = position_suffix(encoded.payloads.len());
    let parts = updates
        .present
        .into_iter()
        .map(|participant| Part::Present(Box::new(participant)))
        .chain(updates.events.into_iter().map(Part::Event))
        .chain(updates.left.into_iter().map(Part::Left))
        .chain(updates.sync.then_some(Part::Sync));
    for part in parts {
        let part_bytes = part.bytes()?;
        let mut next_bytes = message_bytes + part.overhead(&message.updates) + part_bytes;
        if next_bytes + suffix.len() >= PAYLOAD_LIMIT {
            let has_updates = !message.updates.is_empty();
            let next_suffix = position_suffix(encoded.payloads.len() + usize::from(has_updates));
            next_bytes = envelope + part.overhead(&empty) + part_bytes;
            if next_bytes + next_suffix.len() >= PAYLOAD_LIMIT {
                encoded
                    .dropped_projects
                    .insert((message.replica, message.project));
                if encoded
                    .largest_dropped_update
                    .is_none_or(|(_, largest)| part_bytes > largest)
                {
                    encoded.largest_dropped_update = Some((message.project, part_bytes));
                }
                continue;
            }
            append(&mut encoded.payloads, message, &suffix)?;
            message.updates = ProjectBatch::default();
            suffix = next_suffix;
        }
        message_bytes = next_bytes;
        part.append(&mut message.updates);
    }
    if !message.updates.is_empty() {
        append(&mut encoded.payloads, message, &suffix)?;
    }
    Ok(())
}

pub(super) fn encode_gaps(gaps: &BTreeSet<ProjectGap>) -> Result<Vec<String>> {
    gaps.iter()
        .map(|&(replica, project)| {
            serde_json::to_string(&RelayMessage {
                replica,
                project,
                updates: ProjectBatch::default(),
                gap: true,
            })
            .context("encode live relay gap")
        })
        .collect()
}

fn append(payloads: &mut Vec<String>, message: &RelayMessage, suffix: &str) -> Result<()> {
    let mut json = serde_json::to_string(message).context("encode live relay message")?;
    json.push_str(suffix);
    payloads.push(json);
    Ok(())
}

/// Postgres folds identical payloads in one transaction. Encode the chunk
/// position as trailing JSON whitespace to keep even identical chunks distinct.
fn position_suffix(position: usize) -> String {
    if position == 0 {
        return String::new();
    }
    format!("{position:b}")
        .chars()
        .map(|bit| if bit == '0' { ' ' } else { '\t' })
        .collect()
}

#[cfg(test)]
#[path = "_tests_/payload_tests.rs"]
mod tests;

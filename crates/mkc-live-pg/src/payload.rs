//! Pack each project's events into valid Postgres notification payloads, and decode the
//! notifications of the listened channels.

use std::collections::BTreeSet;

use mkc_domain::ids::ProjectId;
use mkc_live_interface::error::{ErrorResultExt, Result};
use mkc_live_interface::relay::{InboundEvent, RelayMessage, TickBatch};
use serde_json::Value;

use crate::pending_gaps::ProjectGap;

pub(super) const NOTICE_CHANNEL: &str = "mkc_live_notice";
pub(super) const RELAY_CHANNEL: &str = "mkc_live_relay";
/// The channel of the runner command queue. Its payload is the sandbox ID as UUID text.
pub(super) const RUNNER_COMMAND_CHANNEL: &str = "mkc_runner_command";
const PAYLOAD_LIMIT: usize = 7_900;

/// Relay payloads and any dropped event to report for one tick.
pub(super) struct EncodedTick {
    /// The payloads to send in one transaction.
    pub(super) payloads: Vec<String>,
    /// The project and serialized byte length of the largest dropped event.
    pub(super) largest_dropped_event: Option<(ProjectId, usize)>,
    /// The replica and project of each dropped event.
    pub(super) dropped_projects: BTreeSet<ProjectGap>,
}

/// Decode a notification of a listened channel. The sandbox ID of a runner command notice is
/// plain text, which the JSON decoder reads as a string, so that every channel has one error.
pub(super) fn decode(channel: &str, payload: &str) -> serde_json::Result<Option<InboundEvent>> {
    match channel {
        NOTICE_CHANNEL => Ok(Some(InboundEvent::Notice(serde_json::from_str(payload)?))),
        RELAY_CHANNEL => Ok(Some(InboundEvent::Relay(serde_json::from_str(payload)?))),
        RUNNER_COMMAND_CHANNEL => Ok(Some(InboundEvent::RunnerCommand {
            sandbox: serde_json::from_value(Value::String(payload.to_owned()))?,
        })),
        _ => Ok(None),
    }
}

pub(super) fn encode(batch: TickBatch) -> Result<EncodedTick> {
    let mut payloads = Vec::new();
    let mut largest_dropped_event = None;
    let mut dropped_projects = BTreeSet::new();
    for (project, events) in batch.projects {
        let mut message = RelayMessage {
            replica: batch.replica,
            project,
            events: Vec::new(),
            gap: false,
        };
        let envelope = serde_json::to_vec(&message)
            .context("measure live relay envelope")?
            .len();
        let mut message_bytes = envelope;
        let mut suffix = position_suffix(payloads.len());
        for event in events {
            let event_bytes = serde_json::to_vec(&event)
                .context("measure live client event")?
                .len();
            let has_events = !message.events.is_empty();
            let mut next_bytes = message_bytes + usize::from(has_events) + event_bytes;
            if next_bytes + suffix.len() >= PAYLOAD_LIMIT {
                let next_suffix = position_suffix(payloads.len() + usize::from(has_events));
                next_bytes = envelope + event_bytes;
                if next_bytes + next_suffix.len() >= PAYLOAD_LIMIT {
                    dropped_projects.insert((batch.replica, project));
                    if largest_dropped_event
                        .is_none_or(|(_, largest_bytes)| event_bytes > largest_bytes)
                    {
                        largest_dropped_event = Some((project, event_bytes));
                    }
                    continue;
                }
                append(&mut payloads, &message, &suffix)?;
                message.events.clear();
                suffix = next_suffix;
            }
            message_bytes = next_bytes;
            message.events.push(event);
        }
        if !message.events.is_empty() {
            append(&mut payloads, &message, &suffix)?;
        }
    }
    Ok(EncodedTick {
        payloads,
        largest_dropped_event,
        dropped_projects,
    })
}

pub(super) fn encode_gaps(gaps: &BTreeSet<ProjectGap>) -> Result<Vec<String>> {
    gaps.iter()
        .map(|&(replica, project)| {
            serde_json::to_string(&RelayMessage {
                replica,
                project,
                events: Vec::new(),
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

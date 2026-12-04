//! JSON objects sent and received by a project socket.

use std::collections::BTreeMap;

use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;
#[cfg(feature = "openapi")]
use utoipa::ToSchema;
use uuid::Uuid;

use crate::presence::{Participant, PresenceEvent, PresenceUpdate};

/// A stored record changed. Read the record through its REST operation.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub struct Notice {
    /// The kind of stored record.
    pub kind: String,
    /// The identity of the changed record.
    pub id: Uuid,
    /// The sequence defined by the notice kind.
    pub sequence: i64,
}

/// The live channel signals for stored records.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "kebab-case", tag = "type")]
pub enum ServerSignal {
    /// One stored record changed.
    Notice(Notice),
    /// Read again each kind shown by the client.
    Resync,
}

/// The server signals that update the list of participants.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "kebab-case", tag = "type")]
pub enum PresenceSignal {
    /// Replace the list of participants.
    Presence {
        /// The other connections of the project, in order of arrival.
        participants: Vec<Participant>,
    },
    /// Add a connection or replace its kept state.
    Join {
        /// The new or updated participant.
        participant: Box<Participant>,
    },
    /// Remove a connection.
    Leave {
        /// The connection that left the project.
        connection: Uuid,
    },
}

/// An incoming event uses its kind as the message type.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(untagged)]
pub enum ClientEvent {
    /// One of the live presence event kinds.
    Presence(PresenceEvent),
    /// An extension kind admitted by the hub's configuration.
    Registered(RegisteredEvent),
}

impl ClientEvent {
    /// The value of the message's `type` field.
    pub fn kind(&self) -> &str {
        match self {
            Self::Presence(event) => event.kind(),
            Self::Registered(event) => &event.kind,
        }
    }

    /// Turn an admitted client event into an event for its peers.
    pub fn for_peers(self, connection: Uuid) -> PeerEvent {
        match self {
            Self::Presence(event) => PeerEvent::Presence(PresenceUpdate { connection, event }),
            Self::Registered(event) => PeerEvent::Registered(event),
        }
    }
}

/// An extension kind and its fields in the same JSON object.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub struct RegisteredEvent {
    #[serde(rename = "type", deserialize_with = "extension_type")]
    #[cfg_attr(
        feature = "openapi",
        schema(
            pattern = r"^(?!(?:notice|resync|presence|join|leave|location|cursor|view|selection)(?![\s\S]))"
        )
    )]
    kind: String,
    #[serde(flatten)]
    fields: BTreeMap<String, Value>,
}

fn extension_type<'de, D: Deserializer<'de>>(deserializer: D) -> Result<String, D::Error> {
    let kind = String::deserialize(deserializer)?;
    match kind.as_str() {
        "notice" | "resync" | "presence" | "join" | "leave" | "location" | "cursor" | "view"
        | "selection" => Err(D::Error::custom("message type has a built-in shape")),
        _ => Ok(kind),
    }
}

/// An event sent to other sockets of the project.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(untagged)]
pub enum PeerEvent {
    /// A presence event stamped by the hub.
    Presence(PresenceUpdate),
    /// An extension event with its original fields.
    Registered(RegisteredEvent),
}

/// A message sent to a project socket in one text frame.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(untagged)]
pub enum ServerMessage {
    /// A notice or resync signal from the server.
    Signal(ServerSignal),
    /// A snapshot or update to the presence list.
    Presence(PresenceSignal),
    /// An event sent by another socket of the project.
    ClientEvent(PeerEvent),
}

#[cfg(test)]
#[path = "_tests_/messages_tests.rs"]
mod messages_tests;

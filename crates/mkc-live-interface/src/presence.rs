//! Participant and event shapes shared by sockets and replicas.

use mkc_domain::ids::UserId;
use serde::{Deserialize, Serialize};
#[cfg(feature = "openapi")]
use utoipa::ToSchema;
use uuid::Uuid;

#[cfg(feature = "openapi")]
use crate::presence_fields::branch_schema;
use crate::presence_fields::{
    branch, commit, coordinate, instance_key, present_option, pull_request, required_option,
    step_index, zoom,
};
use crate::presence_path::PresencePath;

/// The kind of connection that takes part in presence.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "camelCase")]
pub enum ParticipantKind {
    /// A project member.
    Person,
    /// Reserved for agent sessions.
    Agent,
}

/// One socket and its last kept state.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub struct Participant {
    /// The version 4 UUID of this connection.
    pub connection: Uuid,
    /// The account of this connection.
    pub user: UserId,
    /// The kind of participant.
    pub kind: ParticipantKind,
    /// The display name read when this socket opened.
    pub name: String,
    /// The last location, if any.
    #[serde(deserialize_with = "required_option")]
    #[cfg_attr(feature = "openapi", schema(required))]
    pub location: Option<PresenceLocation>,
    /// The last view, if any.
    #[serde(deserialize_with = "required_option")]
    #[cfg_attr(feature = "openapi", schema(required))]
    pub view: Option<PresenceView>,
    /// The last selection, if any.
    #[serde(deserialize_with = "required_option")]
    #[cfg_attr(feature = "openapi", schema(required))]
    pub selection: Option<PresenceSelection>,
}

impl Participant {
    /// Apply a presence event to the fields kept in snapshots and heartbeats.
    pub fn apply(&mut self, event: &PresenceEvent) {
        match event {
            PresenceEvent::Location { location } => self.location.clone_from(location),
            PresenceEvent::View { view } => self.view.clone_from(view),
            PresenceEvent::Selection { selection } => self.selection.clone_from(selection),
            PresenceEvent::Cursor { .. } => {}
        }
    }
}

/// The place shown in the reader's bar and catalogue.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct PresenceLocation {
    /// The commit of the shown screens, or null when they have no commit.
    #[serde(deserialize_with = "commit")]
    #[cfg_attr(
        feature = "openapi",
        schema(required, pattern = r"^[a-f0-9]{40}(?:[a-f0-9]{24})?(?![\s\S])")
    )]
    pub commit: Option<String>,
    /// The branch shown in the reader's bar, in 1 to 255 UTF-8 bytes without control characters.
    #[serde(deserialize_with = "branch")]
    #[cfg_attr(feature = "openapi", schema(schema_with = branch_schema))]
    pub branch: String,
    /// The pull request shown in the bar, or null for a branch.
    #[serde(deserialize_with = "pull_request")]
    #[cfg_attr(feature = "openapi", schema(required, minimum = 1))]
    pub pull_request: Option<u64>,
    /// The entry path, or null when the reader is at catalogue home.
    #[serde(deserialize_with = "required_option")]
    #[cfg_attr(feature = "openapi", schema(required))]
    pub screen_path: Option<PresencePath>,
    /// The viewport setting in the bar.
    pub viewport: LocationViewport,
    /// The colour scheme in the bar.
    pub color_scheme: PresenceColorScheme,
}

/// A viewport setting that can show one or both sizes.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "camelCase")]
pub enum LocationViewport {
    /// The mobile viewport.
    Mobile,
    /// The desktop viewport.
    Desktop,
    /// Both viewports.
    Both,
}

/// The viewport of one frame.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "camelCase")]
pub enum FrameViewport {
    /// The mobile viewport.
    Mobile,
    /// The desktop viewport.
    Desktop,
}

/// The colour scheme of a location or frame.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "camelCase")]
pub enum PresenceColorScheme {
    /// The light scheme.
    Light,
    /// The dark scheme.
    Dark,
}

/// The identity of one frame in the shown screens.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct PresenceFrame {
    /// The commit of the shown screens, or null when they have no commit.
    #[serde(deserialize_with = "commit")]
    #[cfg_attr(
        feature = "openapi",
        schema(required, pattern = r"^[a-f0-9]{40}(?:[a-f0-9]{24})?(?![\s\S])")
    )]
    pub commit: Option<String>,
    /// The branch shown in the reader's bar, in 1 to 255 UTF-8 bytes without control characters.
    #[serde(deserialize_with = "branch")]
    #[cfg_attr(feature = "openapi", schema(schema_with = branch_schema))]
    pub branch: String,
    /// The entry path of the screen.
    pub screen_path: PresencePath,
    /// The viewport, absent on a reading frame.
    #[serde(
        default,
        deserialize_with = "present_option",
        skip_serializing_if = "Option::is_none"
    )]
    #[cfg_attr(feature = "openapi", schema(nullable = false))]
    pub viewport: Option<FrameViewport>,
    /// The colour scheme of the frame.
    pub color_scheme: PresenceColorScheme,
    /// The index of the displayed use-case step, if any.
    #[serde(
        default,
        deserialize_with = "step_index",
        skip_serializing_if = "Option::is_none"
    )]
    #[cfg_attr(feature = "openapi", schema(nullable = false, maximum = 1_000_000))]
    pub step_index: Option<u32>,
}

/// A cursor anchored to the nearest frame.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub struct PresenceCursor {
    /// The frame nearest the pointer.
    pub frame: PresenceFrame,
    /// The horizontal point in the frame's document.
    #[serde(deserialize_with = "coordinate")]
    #[cfg_attr(feature = "openapi", schema(minimum = -1_000_000, maximum = 1_000_000))]
    pub x: f64,
    /// The vertical point in the frame's document.
    #[serde(deserialize_with = "coordinate")]
    #[cfg_attr(feature = "openapi", schema(minimum = -1_000_000, maximum = 1_000_000))]
    pub y: f64,
    /// The horizontal distance past the frame edge in screen pixels.
    #[serde(deserialize_with = "coordinate")]
    #[cfg_attr(feature = "openapi", schema(minimum = -1_000_000, maximum = 1_000_000))]
    pub dx: f64,
    /// The vertical distance past the frame edge in screen pixels.
    #[serde(deserialize_with = "coordinate")]
    #[cfg_attr(feature = "openapi", schema(minimum = -1_000_000, maximum = 1_000_000))]
    pub dy: f64,
}

/// The zoom and the frame point under the stage centre.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub struct PresenceView {
    /// The canvas zoom.
    #[serde(deserialize_with = "zoom")]
    #[cfg_attr(feature = "openapi", schema(minimum = 0.08, maximum = 4))]
    pub zoom: f64,
    /// The frame nearest the stage centre.
    pub frame: PresenceFrame,
    /// The horizontal point relative to the frame area.
    #[serde(deserialize_with = "coordinate")]
    #[cfg_attr(feature = "openapi", schema(minimum = -1_000_000, maximum = 1_000_000))]
    pub x: f64,
    /// The vertical point relative to the frame area.
    #[serde(deserialize_with = "coordinate")]
    #[cfg_attr(feature = "openapi", schema(minimum = -1_000_000, maximum = 1_000_000))]
    pub y: f64,
}

/// The selected frame or instance.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub struct PresenceSelection {
    /// The selected frame or the frame of a selected instance.
    pub frame: PresenceFrame,
    /// The instance key, absent when the whole frame is selected.
    #[serde(
        default,
        deserialize_with = "instance_key",
        skip_serializing_if = "Option::is_none"
    )]
    #[cfg_attr(
        feature = "openapi",
        schema(nullable = false, pattern = "^[a-f0-9]{64}$")
    )]
    pub key: Option<String>,
}

/// A presence change sent by a participant.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[serde(rename_all = "camelCase", tag = "type")]
pub enum PresenceEvent {
    /// The reader moved to a different place.
    Location {
        /// The current place, or null when the page shows no screens.
        #[serde(deserialize_with = "required_option")]
        #[cfg_attr(feature = "openapi", schema(required))]
        location: Option<PresenceLocation>,
    },
    /// The pointer moved or left the stage.
    Cursor {
        /// The pointer position, or null when the pointer is off the stage.
        #[serde(deserialize_with = "required_option")]
        #[cfg_attr(feature = "openapi", schema(required))]
        cursor: Option<PresenceCursor>,
    },
    /// The reader moved the stage view.
    View {
        /// The current view, or null when the stage shows no section.
        #[serde(deserialize_with = "required_option")]
        #[cfg_attr(feature = "openapi", schema(required))]
        view: Option<PresenceView>,
    },
    /// The reader changed the selection.
    Selection {
        /// The current selection, or null when nothing is selected.
        #[serde(deserialize_with = "required_option")]
        #[cfg_attr(feature = "openapi", schema(required))]
        selection: Option<PresenceSelection>,
    },
}

impl PresenceEvent {
    /// The value of the event's `type` field.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::Location { .. } => "location",
            Self::Cursor { .. } => "cursor",
            Self::View { .. } => "view",
            Self::Selection { .. } => "selection",
        }
    }
}

/// A presence event with the connection assigned by the hub.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub struct PresenceUpdate {
    /// The sender's connection ID.
    pub connection: Uuid,
    /// The type and fields of this event at the top level.
    #[serde(flatten)]
    pub event: PresenceEvent,
}

#[cfg(test)]
#[path = "_tests_/presence_fields_tests.rs"]
mod presence_fields_tests;

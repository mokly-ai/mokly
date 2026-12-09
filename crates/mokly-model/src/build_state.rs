//! The build state v1 that Serve answers at `mokly-viewer/build.json`.
//!
//! A reader gates `schemaVersion` first and ignores unknown fields, so a later
//! Mokly can add an optional field without a new number.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::axes::{ColorScheme, Viewport};

/// Serve's newest rebuild and the render results of its current catalogue.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct BuildStateV1 {
    /// Must equal 1; readers gate it first.
    #[ts(type = "1")]
    pub schema_version: u32,
    /// The revision of the publication whose views the two lists name.
    pub revision: u64,
    /// The newest rebuild of this Serve process, absent before the first one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub rebuild: Option<Rebuild>,
    /// The newest finished rebuild, present only while it is a failure.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub failed_rebuild: Option<FailedRebuild>,
    /// The views of the current catalogue whose first render has not ended,
    /// in catalogue order.
    pub pending_views: Vec<PendingView>,
    /// The views of the current catalogue whose newest render failed, in
    /// catalogue order.
    pub failed_views: Vec<FailedView>,
}

/// One rebuild: a watched change or a manual rebuild request.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Rebuild {
    /// Counts the rebuilds of one Serve process from 1.
    pub number: u64,
    /// Where the rebuild is now.
    pub state: RebuildState,
}

/// The state of one rebuild, in the order that it takes them.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum RebuildState {
    /// The rebuild waits for its delay, or for the rebuild before it.
    Waiting,
    /// The rebuild prepares a new catalogue.
    Running,
    /// Serve adopted the new catalogue.
    Succeeded,
    /// Serve kept the last good catalogue.
    Failed,
}

/// A rebuild that failed, with the diagnostics that Serve printed for it.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct FailedRebuild {
    /// The number of the failed rebuild.
    pub number: u64,
    /// The errors of the failure, in printed order.
    pub diagnostics: Vec<BuildDiagnostic>,
}

/// One view of the catalogue whose first render has not ended.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct PendingView {
    /// The entry path.
    pub path: String,
    /// The viewport of a screen or component view, absent for a page or a document.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub viewport: Option<Viewport>,
    /// The colour scheme of the view.
    pub color_scheme: ColorScheme,
}

/// One view of the catalogue whose newest render failed.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct FailedView {
    /// The entry path.
    pub path: String,
    /// The viewport of a screen or component view, absent for a page or a document.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub viewport: Option<Viewport>,
    /// The colour scheme of the view.
    pub color_scheme: ColorScheme,
    /// The errors of the failed render, in printed order.
    pub diagnostics: Vec<BuildDiagnostic>,
}

/// One error as Serve prints it in plain mode.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct BuildDiagnostic {
    /// The terminal category, such as `build-invalid`.
    pub code: String,
    /// The plain error text, `[mokly/{code}] ` first, without the final line feed.
    pub text: String,
}

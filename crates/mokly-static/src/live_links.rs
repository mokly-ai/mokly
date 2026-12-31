//! Shared portable link tables for static and served live documents.

use mokly_html::links;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::ModelEntry;
use mokly_sidecar::live_bundle::LiveLinkTable;

/// The view axes that select a fixed link table file.
#[derive(Clone, Copy)]
pub struct LinkTableKind(pub(crate) Viewport, pub(crate) ColorScheme);

impl LinkTableKind {
    /// Every supported link table file.
    pub const ALL: [Self; 4] = [
        Self(Viewport::Desktop, ColorScheme::Light),
        Self(Viewport::Desktop, ColorScheme::Dark),
        Self(Viewport::Mobile, ColorScheme::Light),
        Self(Viewport::Mobile, ColorScheme::Dark),
    ];

    /// Stable file name so adding a target does not change existing documents.
    pub fn name(self) -> &'static str {
        match self {
            Self(Viewport::Desktop, ColorScheme::Light) => "links.desktop.light.json",
            Self(Viewport::Desktop, ColorScheme::Dark) => "links.desktop.dark.json",
            Self(Viewport::Mobile, ColorScheme::Light) => "links.mobile.light.json",
            Self(Viewport::Mobile, ColorScheme::Dark) => "links.mobile.dark.json",
        }
    }

    /// Encode the routes that the static composer selects for these axes.
    pub fn encode(self, entries: &[ModelEntry]) -> serde_json::Result<Vec<u8>> {
        serde_json::to_vec(&LiveLinkTable {
            version: 1,
            routes: links::portable_routes(entries, self.0, self.1),
        })
    }
}

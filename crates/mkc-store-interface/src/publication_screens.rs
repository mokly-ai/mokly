//! Validated comparison selections retained for database-only sharing.

use mkc_domain::entry_path::EntryPath;
use mkc_domain::ids::PublicationId;

use crate::error::Result;

/// A viewport supported by a published screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Viewport {
    /// Desktop layout.
    Desktop,
    /// Mobile layout.
    Mobile,
}

impl Viewport {
    /// Stable persisted spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Desktop => "desktop",
            Self::Mobile => "mobile",
        }
    }
}

/// A color scheme supported by a published screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Scheme {
    /// Light appearance.
    Light,
    /// Dark appearance.
    Dark,
}

impl Scheme {
    /// Stable persisted spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Light => "light",
            Self::Dark => "dark",
        }
    }
}

/// One current screen path and its distinct views from an accepted comparison.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScreenViews {
    /// Current validated entry path, never an inferred route.
    pub screen_path: EntryPath,
    views: [Option<(Viewport, Scheme)>; 4],
}

impl ScreenViews {
    /// Group accepted view pairs under their one validated screen path.
    pub fn new(
        screen_path: EntryPath,
        views: impl IntoIterator<Item = (Viewport, Scheme)>,
    ) -> Self {
        let mut distinct = [None; 4];
        for (viewport, scheme) in views {
            let slot = match (viewport, scheme) {
                (Viewport::Desktop, Scheme::Light) => 0,
                (Viewport::Desktop, Scheme::Dark) => 1,
                (Viewport::Mobile, Scheme::Light) => 2,
                (Viewport::Mobile, Scheme::Dark) => 3,
            };
            distinct[slot] = Some((viewport, scheme));
        }
        Self {
            screen_path,
            views: distinct,
        }
    }

    /// Yield each accepted viewport and scheme once in screen-list order.
    pub fn views(&self) -> impl Iterator<Item = (Viewport, Scheme)> {
        self.views.iter().flatten().copied()
    }
}

/// Optional view filters for an exact entry path.
#[derive(Clone, Debug)]
pub struct Selection {
    /// Selected current entry path.
    pub screen_path: String,
    /// Optional viewport restriction.
    pub viewport: Option<Viewport>,
    /// Optional color scheme restriction.
    pub scheme: Option<Scheme>,
}

/// Queries over the accepted screen selections; callers own authorization.
#[unimock::unimock(api = PublicationScreensMock)]
pub trait PublicationScreens {
    /// Insert the grouped selections while validating, in the same transaction as ready.
    fn insert_publication_screen_views(
        &mut self,
        publication: PublicationId,
        screens: &[ScreenViews],
    ) -> Result<()>;
    /// Test whether one accepted current view satisfies every supplied filter.
    fn publication_screen_selection(
        &mut self,
        publication: PublicationId,
        selection: &Selection,
    ) -> Result<bool>;
}

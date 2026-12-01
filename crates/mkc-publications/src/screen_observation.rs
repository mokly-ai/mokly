//! Current comparison views retained at admission for canonical sharing.

use mkc_mokly_contract::index_records::Screen;
use mkc_mokly_contract::index_values;
use mkc_store_interface::publication_screens::{Scheme, ScreenViews, Viewport};

use crate::screens;

/// Group each current screen's distinct selections under its validated path.
pub(crate) fn views(records: &[Screen]) -> Vec<ScreenViews> {
    screens::current(records)
        .into_iter()
        .map(|screen| {
            ScreenViews::new(
                screen.path,
                screen.views.into_iter().map(|view| {
                    let viewport = match view.viewport {
                        index_values::Viewport::Desktop => Viewport::Desktop,
                        index_values::Viewport::Mobile => Viewport::Mobile,
                    };
                    let scheme = match view.color_scheme {
                        index_values::ColorScheme::Light => Scheme::Light,
                        index_values::ColorScheme::Dark => Scheme::Dark,
                    };
                    (viewport, scheme)
                }),
            )
        })
        .collect()
}

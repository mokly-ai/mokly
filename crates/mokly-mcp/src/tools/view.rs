//! The view of an entry that `render_entry` renders.

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_records::CatalogueView;
use mokly_model::routes;
use serde::Deserialize;
use thiserror::Error;

use crate::browser::{Frame, Layout};

/// The arguments of `render_entry`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields, expecting = "an object")]
pub(super) struct RenderInput {
    pub(super) path: String,
    pub(super) viewport: Option<Viewport>,
    pub(super) color_scheme: Option<ColorScheme>,
    pub(super) full_page: Option<bool>,
}

/// The view to render: its document route, the frame that it lays out in,
/// and how its picture takes its size.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Choice {
    pub(super) route: String,
    pub(super) frame: Frame,
    pub(super) scheme: ColorScheme,
    pub(super) layout: Layout,
}

/// Why the entry has no view to render.
#[derive(Debug, Error)]
pub(super) enum ChoiceError {
    /// No current entry has the path.
    #[error("[mokly-mcp/tools] no current entry at {path}")]
    NoEntry { path: String },
    /// The entry is a use case.
    #[error("[mokly-mcp/tools] {path} is a use case")]
    UseCase { path: String, steps: Vec<String> },
    /// No view of a screen or a component matches.
    #[error("[mokly-mcp/tools] {path} has no matching view")]
    NoView {
        path: String,
        viewport: Option<Viewport>,
        scheme: Option<ColorScheme>,
        views: Vec<(Viewport, ColorScheme)>,
    },
    /// A page has only a light document.
    #[error("[mokly-mcp/tools] {path} is a page, which has only a light document")]
    DarkPage { path: String },
    /// A document does not have the scheme.
    #[error("[mokly-mcp/tools] {path} has no matching document")]
    NoScheme {
        path: String,
        scheme: Option<ColorScheme>,
        schemes: Vec<ColorScheme>,
    },
}

impl ChoiceError {
    /// The text of the tool error.
    pub(super) fn message(&self) -> String {
        match self {
            Self::NoEntry { path } => format!(
                "The catalogue has no current entry at {path}. Call list_entries for the paths."
            ),
            Self::UseCase { path, steps } => format!(
                "{path} is a use case, which has no document of its own. Render one of its step screens: {}.",
                steps.join(", ")
            ),
            Self::NoView {
                path,
                viewport,
                scheme,
                views,
            } => {
                let views: Vec<_> = views
                    .iter()
                    .map(|(viewport, scheme)| {
                        format!("{} {}", viewport_name(*viewport), scheme_name(*scheme))
                    })
                    .collect();
                format!(
                    "{path} has no {} {} view. Its views: {}.",
                    viewport.map_or("any", viewport_name),
                    scheme.map_or("any", scheme_name),
                    views.join(", ")
                )
            }
            Self::DarkPage { path } => {
                format!("{path} is a page, which has only a light document.")
            }
            Self::NoScheme {
                path,
                scheme,
                schemes,
            } => {
                let schemes: Vec<_> = schemes.iter().copied().map(scheme_name).collect();
                format!(
                    "{path} has no {} document. Its schemes: {}.",
                    scheme.map_or("any", scheme_name),
                    schemes.join(", ")
                )
            }
        }
    }
}

/// Find the current entry at the path of `input`, and choose its view.
pub(super) fn choose(
    index: &CatalogueReadModel,
    input: &RenderInput,
) -> Result<Choice, ChoiceError> {
    let path = input.path.as_str();
    let full_page = input.full_page.unwrap_or(false);
    if let Some(screen) = index
        .screens
        .iter()
        .find(|screen| screen.fields().entry.path == path)
    {
        let views: Vec<_> = screen.fields().visual.views.iter().collect();
        return view(input, input.viewport, &views, Layout::Frame { full_page });
    }
    if let Some(component) = index
        .components
        .iter()
        .find(|component| component.fields().entry.path == path)
    {
        let desktop: Vec<_> = component
            .fields()
            .visual
            .views
            .iter()
            .filter(|view| view.viewport == Viewport::Desktop)
            .collect();
        return view(input, Some(Viewport::Desktop), &desktop, Layout::Component);
    }
    let frame = input.viewport.map_or(Frame::Reading, Frame::from);
    if index.pages.iter().any(|page| page.entry.path == path) {
        if input.color_scheme == Some(ColorScheme::Dark) {
            return Err(ChoiceError::DarkPage { path: path.into() });
        }
        return Ok(Choice {
            route: routes::document(path, ColorScheme::Light),
            frame,
            scheme: ColorScheme::Light,
            layout: Layout::Frame { full_page },
        });
    }
    if let Some(document) = index
        .documents
        .iter()
        .find(|document| document.entry.path == path)
    {
        let scheme = input
            .color_scheme
            .or(document.color_schemes.first().copied());
        return match scheme.filter(|scheme| document.color_schemes.contains(scheme)) {
            Some(scheme) => Ok(Choice {
                route: routes::document(path, scheme),
                frame,
                scheme,
                layout: Layout::Frame { full_page },
            }),
            None => Err(ChoiceError::NoScheme {
                path: path.into(),
                scheme,
                schemes: document.color_schemes.clone(),
            }),
        };
    }
    if let Some(use_case) = index
        .use_cases
        .iter()
        .find(|use_case| use_case.entry.path == path)
    {
        return Err(ChoiceError::UseCase {
            path: path.into(),
            steps: use_case
                .steps
                .iter()
                .map(|step| step.screen_path.clone())
                .collect(),
        });
    }
    Err(ChoiceError::NoEntry { path: path.into() })
}

/// The first of `views`, in the order of the index, that matches `viewport`
/// and the scheme of `input`. A value that is not given matches each view. A
/// screen gives the viewport of the call and each of its views. A component
/// gives desktop and its desktop views, as its frame in the viewer shows its
/// desktop view.
fn view(
    input: &RenderInput,
    viewport: Option<Viewport>,
    views: &[&CatalogueView],
    layout: Layout,
) -> Result<Choice, ChoiceError> {
    let matches = |view: &&&CatalogueView| {
        viewport.is_none_or(|viewport| viewport == view.viewport)
            && input
                .color_scheme
                .is_none_or(|scheme| scheme == view.color_scheme)
    };
    match views.iter().find(matches) {
        Some(view) => Ok(Choice {
            route: routes::view(&input.path, view.viewport, view.color_scheme),
            frame: view.viewport.into(),
            scheme: view.color_scheme,
            layout,
        }),
        None => Err(ChoiceError::NoView {
            path: input.path.clone(),
            viewport,
            scheme: input.color_scheme,
            views: views
                .iter()
                .map(|view| (view.viewport, view.color_scheme))
                .collect(),
        }),
    }
}

/// The wire name of a viewport.
pub(super) fn viewport_name(viewport: Viewport) -> &'static str {
    match viewport {
        Viewport::Mobile => "mobile",
        Viewport::Desktop => "desktop",
    }
}

/// The wire name of a colour scheme.
pub(super) fn scheme_name(scheme: ColorScheme) -> &'static str {
    match scheme {
        ColorScheme::Light => "light",
        ColorScheme::Dark => "dark",
    }
}

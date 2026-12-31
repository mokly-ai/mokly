//! Request diagnostics identify sources and axes without printing data props or CSS.
//!
//! The text of a request is [`Call::text`]: Mokly's words, such as the method
//! names and the colour scheme, as fixed parts, and each source, generation,
//! context, and viewport as input parts. `Display` writes the same text, so
//! each word has one copy.

use std::fmt::{self, Display, Formatter};

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use crate::methods::{Call, ColorScheme, Render};

impl Call {
    /// The text of the request in diagnostics, as `Display` writes it: Mokly's
    /// words are fixed, and each source path, generation, context, and
    /// viewport is input.
    pub(crate) fn text(&self) -> MessageText {
        match self {
            Self::Hello(_) => MessageText::from(fixed!("hello")),
            Self::ReadStorybook(value) => {
                MessageText::from(fixed!("readStorybook ")).input(&value.folder)
            }
            Self::Bundle(_) => MessageText::from(fixed!("bundle")),
            Self::BundleLive(value) => {
                MessageText::from(fixed!("bundleLive ")).input(&value.generation)
            }
            Self::RestoreGeneration(value) => {
                MessageText::from(fixed!("restoreGeneration ")).input(&value.generation)
            }
            Self::Describe(value) => {
                MessageText::from(fixed!("describe ")).input(&value.generation)
            }
            Self::RenderScreen(value) => render(value),
            Self::RenderComponent(value) => render(&value.render),
            Self::RenderStory(value) => axes(
                location(&value.story_id),
                &value.viewport,
                value.color_scheme,
            ),
            Self::RenderPage(value) => location(&value.handle),
            Self::ProcessCss(value) => MessageText::new()
                .input(&value.postcss)
                .fixed(fixed!(" for "))
                .input(&value.source_path),
            Self::TransformViteCss(value) => {
                MessageText::from(fixed!("Vite for ")).input(&value.stylesheet)
            }
            Self::Bindings(value) => {
                MessageText::from(fixed!("bindings ")).input(&value.generation)
            }
            Self::PrepareContext(value) => {
                MessageText::from(fixed!("prepareContext ")).input(&value.context)
            }
            Self::DisposeContext(value) => {
                MessageText::from(fixed!("disposeContext ")).input(&value.context)
            }
            Self::CssModules(value) => {
                MessageText::from(fixed!("cssModules ")).input(&value.generation)
            }
            Self::Dispose(value) => MessageText::from(fixed!("dispose ")).input(&value.generation),
            Self::Shutdown(_) => MessageText::from(fixed!("shutdown")),
        }
    }
}

/// Writes [`Call::text`].
impl Display for Call {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl ColorScheme {
    /// The lowercase name of the colour scheme, as fixed text of a message.
    pub(crate) fn as_fixed(self) -> Fixed {
        match self {
            Self::Light => fixed!("light"),
            Self::Dark => fixed!("dark"),
        }
    }
}

/// Writes [`ColorScheme::as_fixed`].
impl Display for ColorScheme {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_fixed().as_str())
    }
}

/// A rendered definition with its axes, such as
/// `entry.tsx export screen (mobile, dark)`.
fn render(value: &Render) -> MessageText {
    axes(location(&value.handle), &value.viewport, value.color_scheme)
}

/// The location of a definition, then its viewport and colour scheme in
/// parentheses.
fn axes(location: MessageText, viewport: &str, color_scheme: ColorScheme) -> MessageText {
    location
        .fixed(fixed!(" ("))
        .input(viewport)
        .fixed(fixed!(", "))
        .fixed(color_scheme.as_fixed())
        .fixed(fixed!(")"))
}

/// The module and the export of a definition handle, split at its last `#`.
fn location(handle: &str) -> MessageText {
    let (module, export) = handle
        .rsplit_once('#')
        .expect("sidecar definition handles contain the module and export separator");
    MessageText::new()
        .input(module)
        .fixed(fixed!(" export "))
        .input(export)
}

#[cfg(test)]
#[path = "_tests_/request_display_tests.rs"]
mod request_display_tests;

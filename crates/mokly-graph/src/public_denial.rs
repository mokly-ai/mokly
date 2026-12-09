//! Typed public-file policy causes and their normative diagnostic text.
//!
//! The cause of each denial is [`PublicDenial::reason`]: Mokly's words as
//! fixed parts, and each plugin, stylesheet, and file as input parts.
//! `Display` writes [`PublicDenial::text`], the crate tag and the same words,
//! so each sentence has one copy.

use std::fmt;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use thiserror::Error;

/// Typed public-file denials keep source-protection precedence observable.
#[derive(Clone, Debug, Error, Eq, PartialEq)]
pub enum PublicDenial {
    /// A consumer plugin reported this exact private source.
    Postcss {
        /// Reporting plugin.
        plugin: String,
        /// Logical stylesheet input.
        stylesheet: String,
        /// Stylesheet-relative file for the recovery action.
        relative_file: String,
    },
    /// A Vite stylesheet transform reported this private source.
    Vite {
        /// Logical stylesheet input.
        stylesheet: String,
        /// Stylesheet-relative file for the recovery action.
        relative_file: String,
    },
    /// Authored files cannot occupy the generated resource namespace.
    Generated,
    /// Unsafe path or escape before tree access.
    Unsafe,
    /// Hidden segments cannot enter the public closure.
    Hidden,
    /// Consumer installed dependencies are private.
    Dependency,
    /// Configured package or output directory.
    Private,
    /// Root glob takes precedence over other source causes.
    RootMatch,
    /// Reserved source basename.
    Reserved,
    /// Exact inventoried source.
    Listed,
    /// CSS source or asset; the lister supplies the recovery action.
    Imported {
        /// Importing source path.
        stylesheet: String,
    },
    /// Missing or non-file target.
    Unavailable,
    /// A lexical child query proves the target is absent, rather than unreadable or nonregular.
    Missing,
    /// A lexical path component is a symbolic link.
    Symlink,
    /// The projected physical identity escaped confinement.
    Escape,
}

impl PublicDenial {
    /// Normative policy cause, without a diagnostic category prefix: Mokly's
    /// words as fixed parts, and the plugin, the stylesheet, and the quoted
    /// file as input.
    pub fn reason(&self) -> MessageText {
        match self {
            Self::Postcss {
                plugin,
                stylesheet,
                relative_file,
            } => excluded(
                MessageText::from(fixed!("PostCSS plugin "))
                    .input(plugin)
                    .fixed(fixed!(" reported it as a dependency of "))
                    .input(stylesheet),
                relative_file,
            )
            .fixed(fixed!(" or source(none) with explicit @source)")),
            Self::Vite {
                stylesheet,
                relative_file,
            } => excluded(
                MessageText::from(fixed!("the Vite setup reported it as a dependency of "))
                    .input(stylesheet),
                relative_file,
            )
            .fixed(fixed!(")")),
            Self::Generated => fixed!("reserved generated namespace").into(),
            Self::Unsafe => fixed!("unsafe or escaping path").into(),
            Self::Hidden => fixed!("hidden path segment").into(),
            Self::Dependency => fixed!("consumer dependency tree").into(),
            Self::Private => fixed!("private package or output tree").into(),
            Self::RootMatch => fixed!("matched by a source root").into(),
            Self::Reserved => fixed!("reserved source basename").into(),
            Self::Listed => fixed!("listed authoring input").into(),
            Self::Imported { stylesheet } => MessageText::from(fixed!("imported by "))
                .input(stylesheet)
                .fixed(fixed!(
                    "; reference the delivered route under static/mokly-generated/ or keep a separate public copy"
                )),
            Self::Unavailable | Self::Missing => {
                fixed!("missing, non-regular, or outside the repository").into()
            }
            Self::Symlink => fixed!("symbolic link in public path").into(),
            Self::Escape => fixed!("outside the repository").into(),
        }
    }

    /// The text of the denial, as `Display` writes it: the crate tag as a
    /// fixed part, then the parts of the cause. A missing public file names
    /// its own cause.
    pub fn text(&self) -> MessageText {
        let tag = MessageText::from(fixed!("[mokly-graph/public-policy] "));
        match self {
            Self::Missing => tag.fixed(fixed!("missing public file")),
            _ => tag.append(self.reason()),
        }
    }
}

/// Writes [`PublicDenial::text`].
impl fmt::Display for PublicDenial {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

/// The recovery of a private source that a stylesheet tool reported: the
/// stylesheet-relative file in quotes, as input.
fn excluded(reported: MessageText, relative_file: &str) -> MessageText {
    reported
        .fixed(fixed!(
            "; exclude it from the plugin's sources (Tailwind: @source not "
        ))
        .input(format!("\"{relative_file}\""))
}

//! The text of each static output failure: the crate tag and Mokly's words as
//! fixed parts, and each value, such as a path, a route, a module request, a
//! line number, or the text of the system or of another library, as input
//! parts. `Display` writes the same text, so each sentence has one copy. The
//! crate tag and the words that join the parts of a failure around its causes
//! are constants, so a reader that prints other words finds the same text.

use std::fmt;

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::BUILD_CANCELLED;

use crate::error::{Error, InternalError};

/// The crate tag at the start of the text of each [`Error`].
pub const TAG: Fixed = fixed!("[mokly-static] ");
/// The words between the two causes of [`Error::Recovery`].
pub const RECOVERY_FAILED: Fixed = fixed!("\nRecovery failed: ");
/// The words between the causes of [`Error::Recovery`] and its path.
pub const RETAINED_PATH: Fixed = fixed!("\nInspect retained recovery path ");
/// The words before the cause of [`Error::Installed`].
pub const INSTALLED: Fixed = fixed!("The new site is installed. Cleanup failed: ");
/// The words between the cause of [`Error::Installed`] and its path.
pub const REMAINING_PATH: Fixed = fixed!("\nInspect remaining recovery path ");
/// The end of the text of [`Error::Recovery`] and [`Error::Installed`], after
/// the path.
pub const PATH_END: Fixed = fixed!(".");
/// The words before the cause of [`InternalError::Rename`].
pub const RENAME_FAILED: Fixed = fixed!("exclusive rename failed: ");

impl Error {
    /// The text of the error, as `Display` writes it: the crate tag
    /// `[mokly-static] ` and Mokly's words are fixed, and each path, route,
    /// request, and line or column number is input. A nested static output
    /// failure, a render failure, a frame probe failure, and an internal
    /// failure keep their own parts. Fixed line feeds separate the causes of
    /// a failed recovery and the path that it retains.
    pub fn text(&self) -> MessageText {
        MessageText::from(TAG).append(self.sentence())
    }

    /// The text without the crate tag.
    fn sentence(&self) -> MessageText {
        match self {
            Self::ModuleEncoding { path } => {
                around(fixed!("Viewer script is not UTF-8: "), path, fixed!("."))
            }
            Self::Destination { path } => around(
                fixed!("Unsafe output directory: "),
                path.display(),
                fixed!("."),
            ),
            Self::Unowned { path, .. } => around(
                fixed!("Output is not owned by Mokly: "),
                path.display(),
                fixed!("."),
            ),
            Self::Ownership { path } => around(
                fixed!("Invalid export ownership inventory: "),
                path.display(),
                fixed!("."),
            ),
            Self::Unexpected { path } => around(
                fixed!("Unexpected or unsafe output entry at "),
                path.display(),
                fixed!("."),
            ),
            Self::UnexpectedEntries { path, .. } => around(
                fixed!("Unexpected output entries in "),
                path.display(),
                fixed!("."),
            ),
            Self::Reserved { path } => around(
                fixed!("Output is reserved at "),
                path.display(),
                fixed!(". Confirm no writer is active and inspect its backup before recovery."),
            ),
            Self::Replaced { path } => around(
                fixed!("Output changed during the build: "),
                path.display(),
                fixed!(". Retry after checking the directory."),
            ),
            Self::InputsChanged { path } => around(
                fixed!("Inputs changed during the build: "),
                path.display(),
                fixed!(". Build again."),
            ),
            Self::Cancelled => MessageText::from(BUILD_CANCELLED),
            Self::Portable { path } => MessageText::from(fixed!("The output path \""))
                .escaped_input(path, Escape::Json)
                .fixed(fixed!(
                    "\" is not portable. Rename that file or folder, then build again."
                )),
            Self::UploadField { source } => {
                source.problem().fixed(fixed!(" ")).fixed(source.recovery())
            }
            Self::Collision { path, other } => {
                around(fixed!("Output paths collide: "), path, fixed!(" and "))
                    .input(other)
                    .fixed(fixed!("."))
            }
            Self::TooLarge { path } => {
                around(fixed!("Output file exceeds 64 MiB: "), path, fixed!("."))
            }
            Self::FamilyTooLarge { source } => source.text(),
            Self::Recovery {
                primary,
                cleanup,
                path,
            } => primary
                .text()
                .fixed(RECOVERY_FAILED)
                .append(cleanup.text())
                .append(around(RETAINED_PATH, path.display(), PATH_END)),
            Self::Installed { source, path } => MessageText::from(INSTALLED)
                .append(source.text())
                .append(around(REMAINING_PATH, path.display(), PATH_END)),
            Self::Empty => MessageText::from(fixed!("The catalogue is empty.")),
            Self::Invalid { path } => {
                around(fixed!("Invalid static output at "), path, fixed!("."))
            }
            Self::FrameProbe { route, reason } => MessageText::new()
                .input(route)
                .fixed(fixed!(": "))
                .append(reason.text()),
            Self::ModuleSyntax { path, line, column } => around(
                fixed!("Could not read module references: "),
                path,
                fixed!(":"),
            )
            .input(line)
            .fixed(fixed!(":"))
            .input(column)
            .fixed(fixed!(".")),
            Self::ModuleReference { path, request } => around(
                fixed!("Module resource is unavailable: "),
                path,
                fixed!(" -> "),
            )
            .input(request)
            .fixed(fixed!(".")),
            Self::Render { source } => source.text(),
            Self::Internal(source) => source.text(),
        }
    }
}

/// Writes [`Error::text`].
impl fmt::Display for Error {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl InternalError {
    /// The text of the failure, as `Display` writes it: Mokly's words and the
    /// operation name are fixed, and each path, route, and the text of the
    /// system, of `serde_json`, of `mokly-platform`, and of the source tree
    /// are input. A nested comparison or catalogue error keeps its own parts.
    /// An output format failure is the one exception to Mokly's fixed words:
    /// `FormatError` of `mokly-model` gives no parts, so its tag and its
    /// sentence are input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::MissingDetail { path } => {
                MessageText::from(fixed!("missing projected detail for \""))
                    .escaped_input(path, Escape::Debug)
                    .fixed(fixed!("\""))
            }
            Self::Detail { source } => {
                MessageText::from(fixed!("cannot encode detail: ")).append(source.text())
            }
            Self::MissingModuleDigest { path } => {
                MessageText::from(fixed!("sidecar module digest is missing for "))
                    .input(path.display())
            }
            Self::Comparison { source } => {
                MessageText::from(fixed!("comparison projection failed: ")).append(source.text())
            }
            Self::IncompleteDocuments => MessageText::from(fixed!(
                "the render stream ended before every document was written"
            )),
            Self::IncompleteProjections => MessageText::from(fixed!(
                "the workspace projection ended before every entry detail was projected"
            )),
            Self::IncompleteDetails => MessageText::from(fixed!(
                "the entry detail stream ended before every entry detail was written"
            )),
            Self::BeforeUsage { route, source } => around(
                fixed!("before view usage could not be stored or restored for "),
                route,
                fixed!(": "),
            )
            .input(source),
            Self::LiveMap { route, source } => around(
                fixed!("live map could not be encoded for "),
                route,
                fixed!(": "),
            )
            .input(source),
            Self::LiveLinkTable { path, source } => around(
                fixed!("live link table could not be encoded for "),
                path,
                fixed!(": "),
            )
            .input(source),
            Self::Io {
                operation,
                path,
                source,
            } => MessageText::from(*operation)
                .fixed(fixed!(" failed at "))
                .input(path.display())
                .fixed(fixed!(": "))
                .input(source),
            Self::Rename { source } => MessageText::from(RENAME_FAILED).input(source),
            Self::Format { source } => {
                MessageText::from(fixed!("output format failed: ")).input(source)
            }
            Self::Catalogue { source } => {
                MessageText::from(fixed!("source policy failed: ")).append(source.text())
            }
            Self::Source { source } => {
                MessageText::from(fixed!("source capture failed: ")).input(source)
            }
        }
    }
}

/// Writes [`InternalError::text`].
impl fmt::Display for InternalError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

/// Mokly's words before and after one value.
fn around(before: Fixed, value: impl fmt::Display, after: Fixed) -> MessageText {
    MessageText::from(before).input(value).fixed(after)
}

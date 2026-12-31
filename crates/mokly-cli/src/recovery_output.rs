//! Complete recovery paths bypass terminal width limits and retain safe display text.

use std::path::Path;

use mokly_catalogue::error::CatalogueError;
use mokly_model::fixed;
use mokly_model::runtime_diagnostic::BUILD_CANCELLED;
use mokly_static::error::Error;

use crate::build::{BuildError, CLEANUP_FAILED, SHUTDOWN_FAILED, TAG, VIEWER_UNAVAILABLE};
use crate::output::{Mode, Style, warning_line};
use crate::redaction::{LineFeeds, Message, Redactor, SafeText, Separators};
use crate::static_errors::detail;
use crate::tag_prefixes::{untagged, without_prefixes};
use crate::unprinted::left_out;

/// Display a path relative to the invocation directory only when it is inside it.
pub fn path(path: &Path, cwd: &Path, redactor: &Redactor) -> SafeText {
    redactor.redact(&shown(path, cwd))
}

/// The output directory of a build relative to the repository, as input with
/// `/` separators. A directory outside the repository keeps its whole path.
pub fn output_directory(directory: &Path, repository: &Path) -> Message {
    let relative = directory.strip_prefix(repository).unwrap_or(directory);
    Message::new().native_path(relative, Separators::Slash)
}

/// The path relative to the invocation directory, as input. The directory
/// stays before it as text that does not print, so a secret that spans it
/// matches.
fn shown(path: &Path, cwd: &Path) -> Message {
    let relative = path.strip_prefix(cwd).unwrap_or(path);
    let relative = if relative.as_os_str().is_empty() {
        Path::new(".")
    } else {
        relative
    };
    let whole = path.to_string_lossy();
    let directory = whole
        .strip_suffix(&*relative.to_string_lossy())
        .unwrap_or_default();
    left_out(Message::new(), directory).native_path(relative, Separators::Native)
}

/// The path as its line shows it, between the text of the failure around each
/// place that names it. That text does not print, so a secret that spans the
/// path at one of these places matches.
fn placed(path: &Path, cwd: &Path, failure: &str) -> Message {
    let name = path.to_string_lossy();
    let failure = failure.strip_prefix(TAG.as_str()).unwrap_or(failure);
    let places = || failure.match_indices(&*name).map(|(place, _)| place);
    let before = places().fold(Message::new(), |message, place| {
        left_out(message.left_out_text(&TAG.into()), &failure[..place])
    });
    places().fold(before.append(shown(path, cwd)), |message, place| {
        left_out(message, &failure[place + name.len()..])
    })
}

/// Keep a successful publication's retained snapshot path complete in either mode.
pub fn retained_publication(style: &Style, path: &SafeText, redactor: &Redactor) -> SafeText {
    if style.mode == Mode::Plain {
        let mut line = SafeText::from(fixed!(
            "[mokly/warning] Publication completed. The local build remains at "
        ));
        line.push(path);
        line.push_fixed(fixed!(". Remove it when you no longer need it.\n"));
        return line;
    }
    let mut warning = warning_line(
        style,
        &Message::from(fixed!(
            "Publication completed. The local build remains. Remove it when you no longer need it."
        )),
        redactor,
        false,
    );
    warning.push_fixed(fixed!("  Recovery path: "));
    warning.push(path);
    warning.push_fixed(fixed!("\n"));
    warning
}

/// Format unique recovery paths from a build failure without width truncation.
pub fn build(error: &BuildError, cwd: &Path, redactor: &Redactor) -> SafeText {
    let mut paths = Vec::new();
    collect_build(error, &mut paths);
    let failure = error.to_string();
    let mut seen = Vec::new();
    let mut output = Message::new();
    for recovery in paths {
        if !seen.contains(&recovery) {
            output = output
                .fixed(fixed!("  Recovery path: "))
                .append(placed(recovery, cwd, &failure))
                .fixed(fixed!("\n"));
            seen.push(recovery);
        }
    }
    redactor.redact(&output)
}

/// The cause of a build failure. Line feeds between causes and the words of
/// a cause without fields are fixed. The text of another cause is input that
/// keeps its line feeds, because a failed render attempt lists one failure on
/// each line.
///
/// The cause holds the whole `Display` text of the failure. The tags and the
/// words of that text that the cause leaves out, such as
/// `; render shutdown failed: `, stay in place as text that does not print, so
/// a secret that spans them matches.
pub(crate) fn cause(error: &BuildError) -> Message {
    let cause = match error {
        BuildError::Static { source } => detail(source, LineFeeds::Keep),
        BuildError::Interrupted { source } => cause(source),
        BuildError::Cleanup {
            primary, cleanup, ..
        } => cause(primary)
            .in_place_of(&CLEANUP_FAILED.into(), fixed!("\nRecovery failed: "))
            .append(detail(cleanup, LineFeeds::Keep)),
        BuildError::Shutdown { primary, shutdown } => {
            return shutdown_failed(cause(primary), shutdown);
        }
        BuildError::Cancelled => Message::from(BUILD_CANCELLED),
        BuildError::Viewer => Message::from(VIEWER_UNAVAILABLE),
        BuildError::Catalogue {
            source: CatalogueError::Runtime { source, .. },
        } => {
            let text = error.to_string();
            let start = text.strip_suffix(&source.message.joined());
            let message = without_prefixes(&source.message);
            let text = untagged(start.unwrap_or_default()).append(message);
            return Message::new().text_with(&text, LineFeeds::Keep);
        }
        _ => return Message::new().text_with(&untagged(&error.to_string()), LineFeeds::Keep),
    };
    tagged(cause)
}

/// The cause of a failed build whose render shutdown also failed, after the
/// message of its primary failure.
pub(crate) fn shutdown_failed(primary: Message, shutdown: &BuildError) -> Message {
    tagged(primary)
        .in_place_of(
            &SHUTDOWN_FAILED.into(),
            fixed!("\nRender shutdown failed: "),
        )
        .append(cause(shutdown))
}

/// The cancelled notice in the place of the text of a cancelled failure. The
/// text of a plain cancellation is the notice itself, after its tags.
pub(crate) fn cancelled(error: &BuildError) -> Message {
    match error {
        BuildError::Cancelled
        | BuildError::Static {
            source: Error::Cancelled,
        } => cause(error),
        _ => Message::new().in_place_of(&untagged(&error.to_string()), BUILD_CANCELLED),
    }
}

/// The message after the tag of a build failure, which does not print.
pub(crate) fn tagged(message: Message) -> Message {
    Message::new().left_out_text(&TAG.into()).append(message)
}

fn collect_build<'a>(error: &'a BuildError, paths: &mut Vec<&'a Path>) {
    match error {
        BuildError::Static { source } => collect_static(source, paths),
        BuildError::Cleanup {
            primary,
            cleanup,
            path,
        } => {
            collect_build(primary, paths);
            collect_static(cleanup, paths);
            paths.push(path);
        }
        BuildError::Shutdown { primary, shutdown } => {
            collect_build(primary, paths);
            collect_build(shutdown, paths);
        }
        _ => {}
    }
}

fn collect_static<'a>(error: &'a Error, paths: &mut Vec<&'a Path>) {
    match error {
        Error::Recovery {
            primary,
            cleanup,
            path,
        } => {
            collect_static(primary, paths);
            collect_static(cleanup, paths);
            paths.push(path);
        }
        Error::Installed { source, path } => {
            collect_static(source, paths);
            paths.push(path);
        }
        Error::Reserved { path } => paths.push(path),
        _ => {}
    }
}

#[cfg(test)]
#[path = "_tests_/recovery_output_tests.rs"]
mod recovery_output_tests;

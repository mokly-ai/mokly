//! Safe publication categories and bounded checkout recovery details.

use std::collections::BTreeSet;
use std::path::Path;

use crate::publication::error;
use crate::publication::failure::Category;
use mokly_publish::error::Error;

use crate::codes::Code;
use crate::output::{Mode, Style};
use crate::redaction::{Message, Redactor, SafeText};

/// Render publication failures without revealing credentials or transport sources.
pub fn render(error: &Error, style: &Style, redactor: &Redactor) -> SafeText {
    let (code, detail) = match error {
        Error::UnsupportedVersion if style.mode == Mode::Rich => {
            (Code::UploadUnsupportedVersion, "")
        }
        Error::InvalidBundle => (
            Code::UploadInvalidBundle,
            "The catalogue upload is invalid. Rebuild the catalogue and retry.",
        ),
        Error::InvalidInstalledFile { path, .. } => {
            let code = Code::UploadInvalidBundle;
            let (_, _, hint) = code.presentation();
            let message = Message::new()
                .fixed("Could not verify installed file ")
                .input(path)
                .fixed(".");
            return style.error_with_recovery(code, message, hint, redactor);
        }
        Error::TooLarge => (
            Code::UploadTooLarge,
            "The catalogue is too large to publish. Reduce the output size or raise the receiver limit.",
        ),
        Error::UnsupportedVersion => (
            Code::UploadUnsupportedVersion,
            "The catalogue service does not support this Mokly version. Update the service and try again.",
        ),
        Error::Unauthorized => (
            Code::UploadUnauthorized,
            "The catalogue upload was not authorized. Check the token and repository access.",
        ),
        Error::Failed | Error::Replan => (
            Code::UploadFailed,
            "The catalogue could not be published. Check the endpoint and connection, then retry.",
        ),
        Error::Transport => (Code::UploadTransport, ""),
        Error::Cancelled => (Code::UploadCancelled, ""),
        Error::Endpoint => (
            Code::CliInvalid,
            "publish endpoint must be an HTTP(S) URL without credentials or a fragment",
        ),
        Error::Token => (
            Code::CliInvalid,
            "publish token must use the bearer-token grammar",
        ),
        Error::Concurrency => (
            Code::CliInvalid,
            "upload concurrency must be an integer from 1 through 32",
        ),
        Error::Checkout => (
            Code::GitFailed,
            "Publish requires a Git checkout with a committed HEAD.",
        ),
        Error::Git { .. } => (
            Code::GitFailed,
            "Git information could not be read. Check the repository and configured base.",
        ),
        Error::Repository => (
            Code::GitFailed,
            "The repository could not be identified. Set --repository to host/owner/name.",
        ),
        Error::Internal(_) => (
            Code::UploadFailed,
            "The catalogue could not be prepared for publication. Rebuild the catalogue and retry.",
        ),
    };
    style.error(code, detail, redactor)
}

/// Render CLI publication failures while retaining local recovery diagnostics.
pub fn command(error: &error::Error, style: &Style, redactor: &Redactor, cwd: &Path) -> SafeText {
    let (code, detail) = match error {
        error::Error::Interrupted { .. } => return render(&Error::Cancelled, style, redactor),
        error::Error::Exchange { source } => return render(source, style, redactor),
        error::Error::Build { failure } => {
            if let Some(error) = failure.native() {
                if crate::pre_installation::cancelled(error) {
                    return render(&Error::Cancelled, style, redactor);
                }
                return crate::build_output::failure(style, error, redactor, cwd);
            }
            let code = match failure.category() {
                Category::BuildInvalid => Code::BuildInvalid,
                Category::ConfigInvalid => Code::ConfigInvalid,
                Category::ConfigMissing => Code::ConfigMissing,
                Category::ExportInvalid => Code::ExportInvalid,
                Category::GitFailed => Code::GitFailed,
                Category::ReviewInvalid => Code::ReviewInvalid,
                Category::ServerFailed => Code::ServerFailed,
            };
            return style.error(code, Message::new().input(failure.detail()), redactor);
        }
        error::Error::HeadChanged => (
            Code::GitFailed,
            "HEAD changed during the build. Run mokly publish again.",
        ),
        error::Error::Uncommitted {
            paths,
            during_build,
            build_directories,
        } => {
            return uncommitted(paths, *during_build, build_directories, style, redactor);
        }
        error::Error::Directory { temporary_root, .. } => {
            let (_, headline, hint) = Code::PublishDirectory.presentation();
            let message = Message::new()
                .fixed(headline)
                .fixed(" Temporary root: ")
                .input(temporary_root.display())
                .fixed(". ")
                .fixed(hint);
            return style.error(Code::PublishDirectory, message, redactor);
        }
    };
    style.error(code, detail, redactor)
}

/// Render at most twenty unique sorted paths, with literal Git ignore patterns.
pub fn uncommitted(
    paths: &[String],
    during_build: bool,
    build_directories: &[String],
    style: &Style,
    redactor: &Redactor,
) -> SafeText {
    let mut paths: Vec<_> = paths.iter().collect::<BTreeSet<_>>().into_iter().collect();
    paths.sort_by(|left, right| left.encode_utf16().cmp(right.encode_utf16()));
    let (_, headline, hint) = Code::GitUncommitted.presentation();
    let mut details = Vec::new();
    if during_build {
        details.push(Message::from("Changes appeared during the build."));
    }
    details.extend(
        paths
            .iter()
            .take(20)
            .map(|path| Message::new().fixed("  - ").input(path)),
    );
    if paths.len() > 20 {
        let count = paths.len() - 20;
        details.push(
            Message::new()
                .fixed("  … ")
                .computed(count)
                .fixed(if count == 1 {
                    " other path."
                } else {
                    " other paths."
                }),
        );
    }
    let rules: BTreeSet<_> = build_directories
        .iter()
        .filter(|directory| {
            paths.iter().take(20).any(|path| {
                path.strip_prefix(directory.as_str())
                    .is_some_and(|suffix| suffix.starts_with('/'))
            })
        })
        .map(|directory| ignore_rule(directory))
        .collect();
    if !rules.is_empty() {
        details.push(Message::from(
            "Add these rules to the repository's .gitignore:",
        ));
        details.extend(
            rules
                .iter()
                .map(|rule| Message::new().fixed("  ").input(rule)),
        );
    }
    if style.mode == Mode::Plain {
        let mut block = Message::new()
            .fixed("[mokly/git-uncommitted] ")
            .fixed(headline)
            .fixed("\n");
        for detail in details {
            block = block.append(detail).fixed("\n");
        }
        return redactor.redact(&block.fixed(hint).fixed("\n"));
    }
    let output = style.error(Code::GitUncommitted, Message::new(), redactor);
    let mut hint_line = SafeText::from("  ");
    hint_line.push_fixed(hint);
    hint_line.push_fixed("\n");
    let detail: SafeText = details
        .into_iter()
        .map(|line| {
            let line = Message::new().fixed("  ").append(line);
            redactor.redact(&line).bounded(style.columns) + &SafeText::from("\n")
        })
        .collect();
    match output.strip_suffix(hint_line.as_str()) {
        Some(header) => header + &detail + &hint_line,
        None => output + &detail,
    }
}

fn ignore_rule(directory: &str) -> String {
    let directory: String = directory
        .chars()
        .map(|character| {
            if "\\*?[]!#".contains(character) {
                format!("\\{character}")
            } else {
                character.to_string()
            }
        })
        .collect();
    format!("/{directory}/")
}

#[cfg(test)]
#[path = "_tests_/publish_errors_tests.rs"]
mod publish_errors_tests;

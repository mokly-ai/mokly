//! Stable terminal categories and fixed recovery copy.

use crate::fixed;
use crate::redaction::Fixed;

/// Stable terminal categories, independent of process exit status.
#[derive(Clone, Copy, Debug)]
pub enum Code {
    /// Catalogue validation or rendering failure.
    BuildInvalid,
    /// Command parsing failure.
    CliInvalid,
    /// Invalid configuration.
    ConfigInvalid,
    /// The host did not grant a Connect link.
    ConnectRefused,
    /// The host does not accept this link version.
    ConnectUnsupportedVersion,
    /// The command cannot run on the current platform.
    ConnectUnsupportedPlatform,
    /// No configuration found.
    ConfigMissing,
    /// Static output failure.
    ExportInvalid,
    /// Failed publish temporary-root allocation.
    PublishDirectory,
    /// Git command failure.
    GitFailed,
    /// Dirty publication checkout.
    GitUncommitted,
    /// Setup found no package manifest.
    InitPackageMissing,
    /// Setup found an invalid package manifest.
    InitPackageInvalid,
    /// A setup path cannot be read or written safely.
    InitPathConflict,
    /// An OAuth sign-in or a stored login failed.
    LoginFailed,
    /// The receiver did not identify a project and Plan URL.
    PublishTargetInvalid,
    /// Comparison failure.
    ReviewInvalid,
    /// Server startup failure.
    ServerFailed,
    /// Missing or mismatched viewer package output.
    ViewerUnavailable,
    /// Upload failure.
    UploadFailed,
    /// Publication was cancelled by its owner.
    UploadCancelled,
    /// Upload retries or transport failed.
    UploadTransport,
    /// Invalid upload bundle.
    UploadInvalidBundle,
    /// Upload exceeds receiver limits.
    UploadTooLarge,
    /// Upload credentials rejected.
    UploadUnauthorized,
    /// A stored login could not authorize the upload.
    UploadStoredLoginUnauthorized,
    /// Receiver does not support the format.
    UploadUnsupportedVersion,
}

impl Code {
    /// Protocol code, headline and recovery hint in that order.
    pub fn presentation(self) -> (Fixed, Fixed, Fixed) {
        match self {
            Self::BuildInvalid => (
                fixed!("build-invalid"),
                fixed!("The catalogue could not be built."),
                fixed!("Fix the reported catalogue source and retry."),
            ),
            Self::CliInvalid => (
                fixed!("cli-invalid"),
                fixed!("The command could not be understood."),
                fixed!("Run `mokly --help` to see commands."),
            ),
            Self::ConfigInvalid => (
                fixed!("config-invalid"),
                fixed!("The Mokly configuration is invalid."),
                fixed!("Fix the reported configuration value and retry."),
            ),
            Self::ConnectRefused => (
                fixed!("connect-refused"),
                fixed!("The host refused the connection."),
                fixed!("Get a new connect code for this checkout and retry."),
            ),
            Self::ConnectUnsupportedVersion => (
                fixed!("connect-unsupported-version"),
                fixed!("The host does not support this Mokly version."),
                fixed!("Run `npm install @mokly/mokly@latest`, then retry."),
            ),
            Self::ConnectUnsupportedPlatform => (
                fixed!("connect-unsupported-platform"),
                fixed!("Mokly connect does not run on this platform."),
                fixed!("Run mokly connect on Linux or macOS."),
            ),
            Self::ConfigMissing => (
                fixed!("config-missing"),
                fixed!("No Mokly configuration was found."),
                fixed!("Run inside a consumer repository or pass `--config`."),
            ),
            Self::PublishDirectory => (
                fixed!("export-invalid"),
                fixed!("The publish build directory could not be prepared."),
                fixed!(
                    "Set TMPDIR, or TMP on Windows, to a writable directory outside the checkout."
                ),
            ),
            Self::ExportInvalid => (
                fixed!("export-invalid"),
                fixed!("The static output could not be written."),
                fixed!("Fix the reported output directory or input and retry."),
            ),
            Self::GitFailed => (
                fixed!("git-failed"),
                fixed!("Git information could not be read."),
                fixed!("Check the repository and configured base."),
            ),
            Self::GitUncommitted => (
                fixed!("git-uncommitted"),
                fixed!("The checkout has uncommitted changes."),
                fixed!("Commit, stash or ignore these files, then publish again."),
            ),
            Self::InitPackageMissing => (
                fixed!("init-package-missing"),
                fixed!("No package.json was found."),
                fixed!("Run `npm init -y`, or pass `--config` inside a package."),
            ),
            Self::InitPackageInvalid => (
                fixed!("init-package-invalid"),
                fixed!("The package.json file is invalid."),
                fixed!("Fix the reported package.json and retry."),
            ),
            Self::InitPathConflict => (
                fixed!("init-path-conflict"),
                fixed!("A setup file could not be written."),
                fixed!("Move or fix the reported path and retry."),
            ),
            Self::LoginFailed => (
                fixed!("login-failed"),
                fixed!("The sign-in did not complete."),
                fixed!("Run `mokly login` again."),
            ),
            Self::PublishTargetInvalid => (
                fixed!("publish-target-invalid"),
                fixed!("No single project to publish to was found."),
                fixed!("Pass `--project`, or a full Plan URL in `--endpoint`."),
            ),
            Self::ReviewInvalid => (
                fixed!("review-invalid"),
                fixed!("The comparison could not be created."),
                fixed!("Fix the reported comparison input and retry."),
            ),
            Self::ServerFailed => (
                fixed!("server-failed"),
                fixed!("The catalogue server could not start."),
                fixed!("Check the reported port or process and retry."),
            ),
            Self::ViewerUnavailable => (
                fixed!("server-failed"),
                fixed!("The catalogue server could not start."),
                fixed!("Build or reinstall the matching @mokly/viewer package and retry."),
            ),
            Self::UploadFailed => (
                fixed!("upload-failed"),
                fixed!("The catalogue could not be published."),
                fixed!("Check the endpoint and connection, then retry."),
            ),
            Self::UploadCancelled => (
                fixed!("upload-failed"),
                fixed!("Publication was cancelled."),
                fixed!("Run mokly publish again when you are ready."),
            ),
            Self::UploadTransport => (
                fixed!("upload-failed"),
                fixed!("The catalogue upload did not complete."),
                fixed!("Check the endpoint and connection, then retry."),
            ),
            Self::UploadInvalidBundle => (
                fixed!("upload-invalid-bundle"),
                fixed!("The catalogue upload is invalid."),
                fixed!("Rebuild the catalogue and retry."),
            ),
            Self::UploadTooLarge => (
                fixed!("upload-too-large"),
                fixed!("The catalogue is too large to publish."),
                fixed!("Reduce the output size or raise the receiver limit."),
            ),
            Self::UploadUnauthorized => (
                fixed!("upload-unauthorized"),
                fixed!("The catalogue upload was not authorized."),
                fixed!("Check the token and repository access."),
            ),
            Self::UploadStoredLoginUnauthorized => (
                fixed!("upload-unauthorized"),
                fixed!("The catalogue upload was not authorized."),
                fixed!("Run mokly login and check repository access."),
            ),
            Self::UploadUnsupportedVersion => (
                fixed!("upload-unsupported-version"),
                fixed!("The receiver does not support this catalogue."),
                fixed!("Upgrade the receiver or use a supported Mokly version."),
            ),
        }
    }
}

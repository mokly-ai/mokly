//! Publish orchestration: clean checkout, build, recheck, then exchange.

use std::fmt;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use mokly_model::output::upload::Publication;
use mokly_publish::accounting::Receipt;
use mokly_publish::checkout::{Checkout, Inspection};
use mokly_publish::identity::ActionsContext;
use mokly_publish::runtime::{Cancellation, Clock, Timer};
use mokly_publish::settings::Settings;
use mokly_publish::snapshot::Prepared;
use tokio::sync::oneshot;

use crate::publication::build::{BuildRequest, Directories, Installed, StaticOutput};
use crate::publication::error::{Error, Result};
use crate::publication::mapping::checkout_result;

/// Longest wait for open reads of the installed output before its removal. A read
/// holds one file of at most 64 MiB.
const RELEASE_LIMIT: Duration = Duration::from_secs(10);

/// Normalized build inputs. Credentials are resolved separately.
#[derive(Clone, Debug)]
pub struct Options {
    /// Invocation directory for normal Git and configuration discovery.
    pub directory: PathBuf,
    /// Installed package version.
    pub version: String,
    /// Optional explicit repository assertion.
    pub repository: Option<String>,
    /// Environment revision context, read only in GitHub Actions.
    pub actions: ActionsContext,
    /// Explicit configuration path.
    pub config: Option<PathBuf>,
    /// Explicit comparison base.
    pub base: Option<String>,
    /// Skip all comparison work and history lookup.
    pub no_changes: bool,
    /// Fail on build warnings before output installation or upload.
    pub strict: bool,
    /// Pinned operation-owned paths excluded from status, never names guessed from Git output.
    pub owned_paths: Vec<PathBuf>,
}

/// Durable command output before the static build starts.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = BuildReporterMock))]
pub trait BuildReporter: Send + Sync {
    /// Report the private build directory exactly once, before calling the builder.
    fn build_directory(&self, directory: &std::path::Path);
    /// Warn with the allocated private root when cleanup fails after publication.
    fn retained_directory(&self, directory: &std::path::Path);
}

/// Resolve the credential and Plan route after the initial checkout check.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ResolveSettingsMock))]
#[async_trait]
pub trait ResolveSettings: Send + Sync {
    /// Resolve the receiver settings for the checked-out repository.
    async fn resolve(
        &self,
        options: &Options,
        inspection: &Inspection,
        publication: &Publication,
        cancellation: &dyn Cancellation,
    ) -> Result<Settings>;
}

impl fmt::Debug for dyn ResolveSettings + '_ {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("ResolveSettings")
    }
}

/// End-to-end publication command boundary.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = PublishMock))]
#[async_trait]
pub trait Publish: Send + Sync {
    /// Run one command. Upload failure never removes the completed build.
    async fn run(
        &self,
        options: &Options,
        settings: &dyn ResolveSettings,
        cancellation: &dyn Cancellation,
    ) -> Result<Receipt>;
}

/// Upload a completed build with the configured publishing credential.
#[cfg_attr(test, unimock::unimock(api = UploadMock))]
#[async_trait]
pub trait Upload: Send + Sync {
    /// Run the upload exchange and report any credential or upload failure.
    async fn publish(
        &self,
        prepared: &Prepared,
        settings: &Settings,
        cancellation: &dyn Cancellation,
    ) -> Result<Receipt>;
}

/// Composition of the independent Git, static output, reporting and exchange seams.
pub struct Command {
    /// Clean checkout and repository identity adapter.
    pub checkout: Arc<dyn Checkout>,
    /// Private output directory allocator.
    pub directories: Arc<dyn Directories>,
    /// Static output transaction, supplied by the composition root.
    pub output: Arc<dyn StaticOutput>,
    /// Durable pre-build directory line.
    pub reporter: Arc<dyn BuildReporter>,
    /// Exchange v1 coordinator.
    pub exchange: Arc<dyn Upload>,
    /// Limit of the wait before cleanup.
    pub clock: Arc<dyn Clock>,
}

impl Command {
    /// Wait until no read of an ended upload round holds the installed output. Windows
    /// cannot remove a directory that a read holds open.
    async fn release(&self, released: oneshot::Receiver<()>) {
        let limit = async { self.clock.sleep(Timer::Release, RELEASE_LIMIT).await };
        tokio::select! {
            biased;
            _ = released => {}
            () = limit => {}
        }
    }
}

#[async_trait]
impl Publish for Command {
    async fn run(
        &self,
        options: &Options,
        settings: &dyn ResolveSettings,
        cancellation: &dyn Cancellation,
    ) -> Result<Receipt> {
        let initial = checkout_result(
            self.checkout
                .inspect(&options.directory, &options.owned_paths, cancellation),
            cancellation,
        )?;
        if !initial.changed_paths.is_empty() {
            return Err(Error::Uncommitted {
                paths: initial.changed_paths,
                during_build: false,
                build_directories: initial.build_directories,
            });
        }
        let publication = checkout_result(
            self.checkout.publication(
                &initial,
                &options.version,
                options.repository.as_deref(),
                &options.actions,
                cancellation,
            ),
            cancellation,
        )?;
        let settings = settings
            .resolve(options, &initial, &publication, cancellation)
            .await?;
        checkout_result(Ok(()), cancellation)?;
        let private_directory = self.directories.create(&initial.root)?;
        let directory = private_directory.join("site");
        self.reporter.build_directory(&directory);
        let request = BuildRequest {
            invocation_directory: options.directory.clone(),
            repository_root: initial.root.clone(),
            directory: directory.clone(),
            config: options.config.clone(),
            base: options.base.clone(),
            no_changes: options.no_changes,
            strict: options.strict,
            publication,
        };
        let (receipt, released) = {
            let Installed { prepared, released } = self.output.build(&request, cancellation)?;
            let final_state =
                self.checkout
                    .inspect(&initial.root, &options.owned_paths, cancellation)?;
            if final_state.root != initial.root || final_state.head_sha != initial.head_sha {
                return Err(Error::HeadChanged);
            }
            if !final_state.changed_paths.is_empty() {
                return Err(Error::Uncommitted {
                    paths: final_state.changed_paths,
                    during_build: true,
                    build_directories: final_state.build_directories,
                });
            }
            let receipt = self
                .exchange
                .publish(prepared.as_ref(), &settings, cancellation)
                .await?;
            (receipt, released)
        };
        self.release(released).await;
        if self.directories.remove(&private_directory).is_err() {
            self.reporter.retained_directory(&private_directory);
        }
        Ok(receipt)
    }
}

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;

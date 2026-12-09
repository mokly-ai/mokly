//! Resolve package/runtime services after output reservation.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::build::BuildError;
use mokly_cli::build_base_reports::BaseReports;
use mokly_cli::grammar::Build;
use mokly_compare::base_selection::PinnedBase;
use mokly_model::output::artifact::File;
use mokly_server::assets::{PackageAssets, ViewerAssets};
use mokly_source_interface::tree::SourceTree;
use mokly_static::modules;

use crate::one_shot_runtime::{OneShotOutput, one_shot_services};
use crate::render_runtime::Services;
use crate::static_runtime::Context;
use crate::{changes_runtime, viewer_assets};

pub(super) struct Setup {
    pub(super) services: Services,
    pub(super) viewer: Vec<File>,
    pub(super) pinned: Option<Arc<PinnedBase>>,
}

pub(super) fn setup(
    cwd: &Path,
    options: &Build,
    context: &Context,
    config: &ResolvedConfig,
    tree: Arc<dyn SourceTree>,
    reports: Arc<BaseReports>,
) -> Result<Setup, BuildError> {
    let pinned = changes_runtime::pin(
        config,
        options,
        reports.cancellation(context.cancellation.clone()),
    )?;
    let assets: &dyn ViewerAssets = &PackageAssets {
        tree: Arc::new(WorkingTree),
    };
    let dist = viewer_assets::dist().ok_or(BuildError::Viewer)?;
    let viewer: Vec<File> = match assets.load(&dist) {
        Ok(files) => files
            .into_iter()
            .map(|(path, file)| File {
                path,
                bytes: file.bytes,
            })
            .collect(),
        Err(_) => return Err(BuildError::Viewer),
    };
    if let Err(source) = modules::validate(&viewer) {
        return Err(BuildError::Static { source });
    }
    let mut services = match one_shot_services(
        tree,
        cwd,
        &config.repo_root,
        &options.common,
        context.cancellation.clone(),
        context.cache.clone(),
        OneShotOutput {
            phases: context.phases.clone(),
            style: context.style.clone(),
            redactor: context.redactor.clone(),
            base_reports: reports,
        },
    ) {
        Ok(services) => services,
        Err(source) => {
            return Err(BuildError::Rendering {
                source: Box::new(source),
                warnings: Vec::new(),
            });
        }
    };
    if pinned.is_some() {
        Arc::make_mut(&mut services.runtime).enable_build_cache_sharing();
    }
    Ok(Setup {
        services,
        viewer,
        pinned,
    })
}

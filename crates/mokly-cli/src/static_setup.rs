//! Pin the base, load the viewer, and take the services after output reservation.

use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::build::BuildError;
use mokly_cli::grammar::Build;
use mokly_compare::base_selection::PinnedBase;
use mokly_model::output::artifact::File;
use mokly_server::assets::{PackageAssets, ViewerAssets};
use mokly_static::modules;

use crate::static_services::{BuildServices, Running};
use crate::{changes_runtime, viewer_assets};

pub(super) struct Setup {
    pub(super) running: Running,
    pub(super) viewer: Vec<File>,
    pub(super) pinned: Option<Arc<PinnedBase>>,
}

pub(super) fn setup(
    options: &Build,
    config: &ResolvedConfig,
    build_services: &BuildServices,
) -> Result<Setup, BuildError> {
    let pinned =
        changes_runtime::pin(config, options, build_services.context.cancellation.clone())?;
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
    let running = build_services.start(&config.repo_root)?;
    Ok(Setup {
        running,
        viewer,
        pinned,
    })
}

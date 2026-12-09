//! Static base preparation can use equal inputs or prefetch a locked install.

use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_compare::base_render::{
    BasePreparationError, BasePreparationResult, BaseProvider, BaseRequest, LateBaseRequest,
};
use mokly_compare::dependency_types::Tier;
use mokly_compare::error::Error;
use mokly_graph::types::RenderGeneration;

use crate::base_dependencies::DependencySources;
use crate::changes_base::NativeBase;
use crate::changes_base_sources::{NativePhases, NativeSources};
use crate::changes_freshness::{PreparedDependencies, SelectionRequest};

impl BaseProvider for NativeBase {
    fn prepare(&self, request: &BaseRequest<'_>) -> BasePreparationResult {
        self.admit(self.validate(request)?)
    }

    fn prepare_late(&self, request: &LateBaseRequest<'_>) -> BasePreparationResult {
        let sources = self.read_sources(&request.source_request())?;
        // Keep the prefetched lease through the real dependency selection.
        let (head, _prefetched_install) = match &sources.dependencies {
            Some(dependencies) if dependencies.base == dependencies.head => {
                return self.prepare_equal_inputs(request, sources);
            }
            Some(dependencies) => self.prefetch_install(request, &sources.config, dependencies)?,
            None => (wait_head(request)?, None),
        };
        self.admit(self.validate_sources(&request.with_head(Some(head.as_ref())), sources)?)
    }
}

impl NativeBase {
    fn prepare_equal_inputs(
        &self,
        request: &LateBaseRequest<'_>,
        sources: NativeSources,
    ) -> BasePreparationResult {
        let speculative_sources = sources.clone();
        let unmapped = self.runtime.dependency_usage.unmapped_directories();
        request.late.hold();
        let prepared = self.validate_with_usage(
            &request.with_head(None),
            speculative_sources,
            Some(&unmapped),
        );
        let head = wait_head(request).inspect_err(|_| request.late.settle(false))?;
        let final_unmapped = self.runtime.dependency_usage.unmapped_directories();
        let keep = final_unmapped == unmapped;
        tracing::info!(
            target: "mokly::build_base",
            event = "state",
            action = if keep { "kept" } else { "repeated" },
            ?unmapped,
            ?final_unmapped,
            "speculative base preparation"
        );
        request.late.settle(keep);
        if keep {
            return self.admit(prepared?);
        }
        drop(prepared);
        self.admit(self.validate_sources(&request.with_head(Some(head.as_ref())), sources)?)
    }

    fn prefetch_install(
        &self,
        request: &LateBaseRequest<'_>,
        config: &ResolvedConfig,
        dependencies: &DependencySources,
    ) -> Result<(Arc<dyn RenderGeneration>, Option<PreparedDependencies>), BasePreparationError>
    {
        let unmapped = self.runtime.dependency_usage.unmapped_directories();
        request.late.hold();
        let prefetched = unmapped.is_empty().then(|| {
            self.dependencies.prepare(
                &request.with_head(None),
                config,
                &SelectionRequest {
                    directories: &[],
                    unmapped: &[],
                    record: false,
                },
                dependencies.clone(),
            )
        });
        let head = wait_head(request);
        let installed = matches!(
            &prefetched,
            Some(Ok(prepared)) if prepared.side.dependencies.tier == Tier::Installed
        );
        let keep = head.is_ok()
            && installed
            && self
                .runtime
                .dependency_usage
                .unmapped_directories()
                .is_empty();
        request.late.settle(keep);
        let action = match (&head, &prefetched) {
            (Err(_), _) => "cancelled",
            (_, None) => "skipped",
            (_, Some(Err(_))) => "failed",
            (_, Some(Ok(_))) if keep => "kept",
            (_, Some(Ok(_))) if installed => "discarded",
            (_, Some(Ok(_))) => "fallback",
        };
        tracing::info!(
            target: "mokly::base_install_prefetch",
            event = "state",
            action,
            "base dependency install prefetch"
        );
        Ok((head?, prefetched.and_then(Result::ok)))
    }
}

fn wait_head(
    request: &LateBaseRequest<'_>,
) -> Result<Arc<dyn RenderGeneration>, BasePreparationError> {
    request
        .late
        .wait()
        .ok_or_else(|| BasePreparationError::new(false, Error::Cancelled))
}

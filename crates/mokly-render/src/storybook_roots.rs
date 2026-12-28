//! Run catalogue root expansion through the shared, source-routed sidecar.

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::{Code, Issue};
use mokly_catalogue::error::{CatalogueError, InternalError, Result};
use mokly_catalogue::storybook_roots::{self, StorybookInputs, StorybookReader, StorybookStories};
use mokly_model::message_text::MessageText;
use mokly_sidecar::methods::Call;
use mokly_sidecar::postcss_evidence::Read;
use mokly_sidecar::storybook::{ReadStorybookParams, ReadStorybookReply};
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::read_evidence::{ReadBaseline, ReadEvidence};

use crate::runtime::Runtime;
use crate::side;

impl Runtime {
    /// Resolve Storybook roots with this runtime's source tree and dependencies.
    pub fn expand_storybook_roots(&self, config: &mut ResolvedConfig) -> Result<()> {
        storybook_roots::expand(config, self.tree.as_ref(), self)?;
        for directory in config.storybook_discovery_dependency_directories() {
            self.dependency_usage.unmapped(directory);
        }
        Ok(())
    }
}

impl StorybookReader for Runtime {
    fn read(
        &self,
        config: &ResolvedConfig,
        folder: &str,
        required: bool,
    ) -> Result<StorybookStories> {
        let side = side::inputs(config, self.base.as_ref(), 0);
        let params = ReadStorybookParams {
            source_root: side.source_root.to_string_lossy().into_owned(),
            configuration_directory: side.configuration_directory,
            repository_roots: side
                .repository_roots
                .iter()
                .map(|path| path.to_string_lossy().into_owned())
                .collect(),
            module_resolution: side.module_resolution,
            folder: folder.into(),
            optional: !required,
        };
        let result = match self.pool.request(Call::ReadStorybook(params)) {
            Ok(MethodResult::Storybook(ReadStorybookReply::Loaded(result))) => result,
            Ok(MethodResult::Storybook(ReadStorybookReply::Failed { main_error })) => {
                return Err(CatalogueError::Config(Issue::new(
                    Code::ConfigInvalid,
                    MessageText::new().input_lines(main_error),
                )));
            }
            Ok(_) => {
                return Err(InternalError::Provider {
                    source: Box::new(std::io::Error::other("expected a readStorybook result")),
                }
                .into());
            }
            Err(source) => {
                return Err(match source.diagnostic() {
                    Some(diagnostic) => CatalogueError::Runtime {
                        source: diagnostic,
                        cause: Some(Box::new(source)),
                    },
                    None => InternalError::Provider {
                        source: Box::new(source),
                    }
                    .into(),
                });
            }
        };
        let mut versions = ReadEvidence::default();
        for input in result.inputs {
            if let Read::WholeFile { path, digest, .. } = input {
                versions.insert(path, ReadBaseline::ObservedWholeFile(digest));
            }
        }
        Ok(StorybookStories {
            main: result.main,
            entries: result.entries,
            inputs: StorybookInputs {
                versions,
                absent: result.absent_inputs.into_iter().collect(),
                unreadable: result.unreadable_inputs.into_iter().collect(),
            },
            dependency_directories: result.dependency_directories,
        })
    }
}

//! Compile the head in parallel with rendering and publish only used parts.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::mpsc::{Receiver, sync_channel};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::live_bundle::{BundleLiveParams, LivePartResult};
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::wire::MethodResult;

use crate::error::{Error, InternalError, Result};
use crate::live_document::{self, LiveDefinition, LiveMap, file_path};
use crate::live_links::LinkTableKind;
use crate::live_warnings::{self, Reason};
use crate::stage_writer::StageWriter;

type Outcomes = std::result::Result<BTreeMap<u32, LivePartResult>, MessageText>;

/// The outcome of a single head compile, shared by the view pass and final assembly.
pub struct LiveBuild {
    head: Arc<dyn RenderGeneration>,
    members: BTreeMap<usize, u32>,
    receiver: Mutex<Receiver<Outcomes>>,
    outcomes: OnceLock<Outcomes>,
    state: Mutex<Views>,
}

#[derive(Default)]
struct Views {
    used_parts: BTreeSet<u32>,
    fallbacks: BTreeMap<String, (usize, u32)>,
}

impl LiveBuild {
    /// Start live compilation before `render` and join it before returning.
    /// A static-only head, disabled parts, and historical generations do not
    /// ask for a sidecar worker.
    pub fn alongside<T>(
        pool: &dyn SidecarPool,
        config: &ResolvedConfig,
        head: Arc<dyn RenderGeneration>,
        render: impl FnOnce(Option<Arc<Self>>) -> T,
    ) -> T {
        let catalogue = head.catalogue();
        let Some(generation) = &catalogue.javascript.generation else {
            return render(None);
        };
        if generation.side != "head" {
            return render(None);
        }
        let members: BTreeMap<_, _> = catalogue
            .model
            .entries
            .iter()
            .enumerate()
            .filter_map(|(index, entry)| {
                LiveDefinition::resolve(entry, &catalogue.javascript)?;
                let part = config.part_index_for_root(entry.metadata.root_index);
                if config.modules.disabled_live_parts.contains(&part) {
                    return None;
                }
                Some((index, u32::try_from(part).ok()?))
            })
            .collect();
        if members.is_empty() {
            return render(None);
        }
        let params = BundleLiveParams {
            generation: generation.id.clone(),
            parts: members
                .values()
                .copied()
                .collect::<BTreeSet<_>>()
                .into_iter()
                .collect(),
        };
        let (sender, receiver) = sync_channel(1);
        let build = Arc::new(Self {
            head,
            members,
            receiver: Mutex::new(receiver),
            outcomes: OnceLock::new(),
            state: Mutex::new(Views::default()),
        });
        thread::scope(|scope| {
            let parent = tracing::Span::current();
            let _ = thread::Builder::new()
                .name("mokly-live-compile".into())
                .spawn_scoped(scope, move || {
                    let _entered = parent.enter();
                    let _ = sender.send(compile(pool, params));
                });
            render(Some(build))
        })
    }

    fn outcomes(&self) -> &Outcomes {
        self.outcomes.get_or_init(|| {
            self.receiver
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .recv()
                .unwrap_or_else(
                    |_| Err(fixed!("could not start the browser compile worker").into()),
                )
        })
    }

    pub(crate) fn map(&self, plan: &DocumentPlan) -> Result<Option<LiveMap>> {
        let Some(part) = self.member(plan) else {
            return Ok(None);
        };
        let Some(LivePartResult::Compiled { modules, .. }) = self
            .outcomes()
            .as_ref()
            .ok()
            .and_then(|parts| parts.get(&part))
        else {
            return Ok(None);
        };
        let catalogue = self.head.catalogue();
        let entry = &catalogue.model.entries[plan.entry];
        let Some(definition) = LiveDefinition::resolve(entry, &catalogue.javascript) else {
            return Ok(None);
        };
        let Some(module) = modules.get(definition.handle) else {
            return Ok(None);
        };
        live_document::map(&catalogue.model.entries, plan, &definition, module)
    }

    pub(crate) fn record_staged(&self, plan: &DocumentPlan, is_live: bool) {
        let Some(part) = self.member(plan) else {
            return;
        };
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if is_live {
            state.used_parts.insert(part);
        } else {
            state
                .fallbacks
                .insert(plan.route.clone(), (plan.entry, part));
        }
    }

    fn member(&self, plan: &DocumentPlan) -> Option<u32> {
        plan.viewport?;
        self.members.get(&plan.entry).copied()
    }

    pub(crate) fn write(&self, writer: &mut StageWriter) -> Result<()> {
        let Ok(parts) = self.outcomes() else {
            return Ok(());
        };
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if state.used_parts.is_empty() {
            return Ok(());
        }
        let mut written = BTreeMap::new();
        for part in &state.used_parts {
            if let Some(LivePartResult::Compiled { files, .. }) = parts.get(part) {
                for file in files {
                    let path = file_path(&file.name);
                    match written.insert(file.name.as_str(), file.text.as_str()) {
                        Some(previous) if previous == file.text => (),
                        Some(_) => {
                            return Err(Error::Collision {
                                other: path.clone(),
                                path,
                            });
                        }
                        None => writer.write(&path, file.text.as_bytes())?,
                    }
                }
            }
        }
        for table in LinkTableKind::ALL {
            let path = file_path(table.name());
            let bytes = table
                .encode(&self.head.catalogue().model.entries)
                .map_err(|source| InternalError::LiveLinkTable {
                    path: path.clone(),
                    source,
                })?;
            writer.write(&path, &bytes)?;
        }
        Ok(())
    }

    /// Report one warning per part, with bounded samples in document route order.
    pub fn warnings(&self, config: &ResolvedConfig) -> Vec<Warning> {
        let outcomes = self.outcomes();
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let catalogue = self.head.catalogue();
        let mut warnings = live_warnings::Parts::default();
        for (route, &(entry, part)) in &state.fallbacks {
            let entry = &catalogue.model.entries[entry];
            let Some(definition) = LiveDefinition::resolve(entry, &catalogue.javascript) else {
                continue;
            };
            let handle = definition.handle;
            let reason = match outcomes {
                Err(error) => Reason::RequestFailed(error),
                Ok(parts) => match parts.get(&part) {
                    Some(LivePartResult::Compiled {
                        unavailable,
                        modules,
                        ..
                    }) => {
                        if let Some(diagnostic) = unavailable.get(handle) {
                            Reason::NodeBuiltin(diagnostic)
                        } else if !modules.contains_key(handle) {
                            Reason::MissingModule
                        } else {
                            Reason::Oversized
                        }
                    }
                    Some(LivePartResult::Unsupported { diagnostic, .. }) => {
                        Reason::Unsupported(diagnostic)
                    }
                    Some(LivePartResult::Failed { diagnostic, .. }) => Reason::Failed(diagnostic),
                    None => Reason::MissingPart,
                },
            };
            warnings.add(part, reason, route);
        }
        warnings.finish(config)
    }
}

#[tracing::instrument(name = "live.compile", skip_all)]
fn compile(pool: &dyn SidecarPool, params: BundleLiveParams) -> Outcomes {
    match pool.request(Call::BundleLive(params)) {
        Ok(MethodResult::BundleLive(result)) => Ok(result
            .parts
            .into_iter()
            .map(|outcome| match &outcome {
                LivePartResult::Compiled {
                    part,
                    files,
                    modules,
                    ..
                } => {
                    let names: BTreeSet<_> = files.iter().map(|file| file.name.as_str()).collect();
                    let valid_name = |name: &&str| {
                        (name.ends_with(".js") || name.ends_with(".mjs"))
                            && name
                                .as_bytes()
                                .first()
                                .is_some_and(u8::is_ascii_alphanumeric)
                            && name
                                .bytes()
                                .all(|byte| byte.is_ascii_alphanumeric() || b"-_.".contains(&byte))
                    };
                    if names.iter().all(valid_name)
                        && modules.values().all(|name| names.contains(name.as_str()))
                    {
                        (*part, outcome)
                    } else {
                        (
                            *part,
                            LivePartResult::Failed {
                                part: *part,
                                diagnostic: "the sidecar returned invalid browser files".into(),
                            },
                        )
                    }
                }
                LivePartResult::Unsupported { part, .. } | LivePartResult::Failed { part, .. } => {
                    (*part, outcome)
                }
            })
            .collect()),
        Ok(_) => Err(fixed!("the sidecar gave an unexpected browser compile reply").into()),
        Err(error) => Err(error.text()),
    }
}

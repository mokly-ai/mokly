//! Prepared live document maps and lazy browser compilation for one Serve generation.

use std::collections::BTreeMap;
use std::sync::{Arc, OnceLock};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_content_types::delivered_content_type;
use mokly_graph::types::RenderGeneration;
use mokly_model::axes::EntryKind;
use mokly_model::catalogue::ModelEntry;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_records::CatalogueView;
use mokly_sidecar::live_bundle::{BundleLiveParams, LivePartResult};
use mokly_sidecar::pool::SidecarPool;
use mokly_static::live_compile::compile;
use mokly_static::live_document::{self, LiveDefinition, LiveMap};
use mokly_static::live_links::LinkTableKind;
use mokly_static::live_warnings::{Parts, Reason};
use tokio::sync::Mutex;

use crate::error::{InternalError, Result};
use crate::evidence::RenderRoute;
use crate::live_files::LiveFile;
use crate::warnings::RenderWarnings;

/// The browser document declarations and lazy compile slots of a current generation.
pub struct LiveViews {
    config: ResolvedConfig,
    generation: String,
    pool: Arc<dyn SidecarPool>,
    warnings: Arc<dyn RenderWarnings>,
    documents: BTreeMap<String, View>,
    modules: BTreeMap<String, Arc<Entry>>,
    parts: BTreeMap<u32, Arc<Part>>,
    tables: BTreeMap<&'static str, Arc<LiveFile>>,
}

struct View {
    map: LiveMap,
    entry: Arc<Entry>,
    position: VisualPosition,
}

#[derive(Clone, Copy)]
enum VisualPosition {
    Screen(usize),
    Component(usize),
}

fn visual_positions(entries: &[ModelEntry]) -> Vec<Option<VisualPosition>> {
    let (mut screens, mut components) = (0.., 0..);
    entries
        .iter()
        .map(|entry| match entry.content.kind() {
            EntryKind::Screen => screens.next().map(VisualPosition::Screen),
            EntryKind::Component => components.next().map(VisualPosition::Component),
            _ => None,
        })
        .collect()
}

struct Entry {
    part: u32,
    handle: String,
    name: String,
}

#[derive(Default)]
pub(crate) struct Part {
    pub(crate) admission: Arc<Mutex<()>>,
    output: OnceLock<CompiledPart>,
}

#[derive(Default)]
struct CompiledPart {
    modules: BTreeMap<String, String>,
    files: BTreeMap<String, Arc<LiveFile>>,
}

impl LiveViews {
    /// Prepare maps and shared tables without requesting any sidecar work.
    pub fn prepare(
        config: &ResolvedConfig,
        head: &dyn RenderGeneration,
        pool: Arc<dyn SidecarPool>,
        warnings: Arc<dyn RenderWarnings>,
    ) -> Result<Option<Arc<Self>>> {
        let catalogue = head.catalogue();
        let Some(generation) = &catalogue.javascript.generation else {
            return Ok(None);
        };
        let mut documents = BTreeMap::new();
        let mut by_handle = BTreeMap::new();
        let mut parts = BTreeMap::new();
        let mut fallback = Parts::default();
        let positions = visual_positions(&catalogue.model.entries);
        for (route, plan) in head.plans() {
            let Some(position) = positions[plan.entry] else {
                continue;
            };
            if plan.viewport.is_none() {
                continue;
            }
            let entry = &catalogue.model.entries[plan.entry];
            let part = config.part_index_for_root(entry.metadata.root_index);
            if config.modules.disabled_live_parts.contains(&part) {
                continue;
            }
            let Ok(part) = u32::try_from(part) else {
                continue;
            };
            let Some(definition) = LiveDefinition::resolve(entry, &catalogue.javascript) else {
                continue;
            };
            let module = by_handle
                .entry((part, definition.handle))
                .or_insert_with(|| {
                    Arc::new(Entry {
                        part,
                        handle: definition.handle.into(),
                        name: format!("serve.{}.{part}.{}.mjs", head.generation_key(), plan.entry),
                    })
                });
            let map =
                match live_document::map(&catalogue.model.entries, plan, &definition, &module.name)
                {
                    Ok(map) => map,
                    Err(source) => {
                        return Err(InternalError::LiveDocument {
                            source: Box::new(source),
                        }
                        .into());
                    }
                };
            if let Some(map) = map {
                documents.insert(
                    route.clone(),
                    View {
                        map,
                        entry: module.clone(),
                        position,
                    },
                );
                parts.entry(part).or_default();
            } else {
                fallback.add(part, Reason::Oversized, route);
            }
        }
        warnings.report(&fallback.finish(config), false);
        if documents.is_empty() {
            return Ok(None);
        }
        let modules = documents
            .values()
            .map(|view| (view.entry.name.clone(), view.entry.clone()))
            .collect();
        let mut tables = BTreeMap::new();
        for kind in LinkTableKind::ALL {
            let bytes = match kind.encode(&catalogue.model.entries) {
                Ok(bytes) => bytes,
                Err(source) => return Err(InternalError::Json { source }.into()),
            };
            let name = kind.name();
            tables.insert(
                name,
                Arc::new(LiveFile::new(bytes.into(), delivered_content_type(name))?),
            );
        }
        Ok(Some(Arc::new(Self {
            config: config.clone(),
            generation: generation.id.clone(),
            pool,
            warnings,
            documents,
            modules,
            parts,
            tables,
        })))
    }

    pub(crate) fn map(&self, route: &str) -> Option<LiveMap> {
        self.live_view(route).map(|view| view.map.clone())
    }

    pub(crate) fn is_live(&self, route: &str) -> bool {
        self.live_view(route).is_some()
    }

    pub(crate) fn index_view<'a>(
        &self,
        index: &'a CatalogueReadModel,
        route: &RenderRoute,
    ) -> Option<&'a CatalogueView> {
        let position = self.documents.get(&route.route)?.position;
        let (path, visual) = match position {
            VisualPosition::Screen(position) => {
                let fields = index.screens.get(position)?.fields();
                (&fields.entry.path, &fields.visual)
            }
            VisualPosition::Component(position) => {
                let fields = index.components.get(position)?.fields();
                (&fields.entry.path, &fields.visual)
            }
        };
        if path != &route.path {
            return None;
        }
        visual.views.iter().find(|view| {
            Some(view.viewport) == route.viewport && view.color_scheme == route.color_scheme
        })
    }

    fn live_view(&self, route: &str) -> Option<&View> {
        let view = self.documents.get(route)?;
        let part = self.parts.get(&view.entry.part)?;
        part.output
            .get()
            .is_none_or(|output| output.modules.contains_key(&view.entry.handle))
            .then_some(view)
    }

    pub(crate) fn part(&self, name: &str) -> Option<(u32, Arc<Part>)> {
        let entry = self.modules.get(name)?;
        Some((entry.part, self.parts.get(&entry.part)?.clone()))
    }

    pub(crate) fn file(&self, name: &str) -> Option<Arc<LiveFile>> {
        if let Some(table) = self.tables.get(name) {
            return Some(table.clone());
        }
        if let Some(entry) = self.modules.get(name) {
            let part = self.parts.get(&entry.part)?.output.get()?;
            return part.files.get(part.modules.get(&entry.handle)?).cloned();
        }
        self.parts
            .values()
            .find_map(|part| part.output.get()?.files.get(name).cloned())
    }

    pub(crate) fn compile(&self, number: u32, part: &Part) -> bool {
        let mut response = compile(
            self.pool.as_ref(),
            BundleLiveParams {
                generation: self.generation.clone(),
                parts: vec![number],
            },
        );
        let mut output = CompiledPart::default();
        if let Ok(results) = &mut response
            && let Some(result @ LivePartResult::Compiled { .. }) = results.get_mut(&number)
            && let LivePartResult::Compiled { files, modules, .. } = result
        {
            let packed = std::mem::take(files)
                .into_iter()
                .map(|file| {
                    let mime = delivered_content_type(&file.name);
                    let item = LiveFile::new(file.text.into(), mime)?;
                    Ok((file.name, Arc::new(item)))
                })
                .collect::<Result<_>>();
            match packed {
                Ok(files) => {
                    output.files = files;
                    output.modules.clone_from(modules);
                }
                Err(_) => {
                    *result = LivePartResult::Failed {
                        part: number,
                        diagnostic: "Serve could not prepare the browser files".into(),
                    };
                }
            }
        }
        let mut warnings = Parts::default();
        let mut failed = false;
        for (route, view) in &self.documents {
            if view.entry.part == number
                && let Some(reason) = Reason::unavailable(&response, number, &view.entry.handle)
            {
                warnings.add(number, reason, route);
                failed = true;
            }
        }
        self.warnings.report(&warnings.finish(&self.config), false);
        let _ = part.output.set(output);
        failed
    }
}

impl Part {
    pub(crate) fn pending(&self) -> bool {
        self.output.get().is_none()
    }
}

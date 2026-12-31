//! Reload prerequisites independently of the requested render's deadline.

use std::sync::Arc;

use crate::bindings::Bindings;
use crate::compiled::{CompiledGeneration, RestoreGeneration};
use crate::error::{Error, Result};
use crate::methods::{Bundle, BundleRequest, Call, CssModules, Describe};
use crate::pool::Pool;
use crate::pool_bundle_cache::BundleAttempt;
use crate::pool_recipes::same_settings;
use crate::pool_state::{Slot, State};
use crate::results::Module;
use crate::reusable_recipe::ReusableRecipe;
use crate::source_digests::rules_out;
use crate::wire::{MethodResult, Request};

/// Inputs that must already be installed before a generation call runs.
pub(super) struct Prerequisites {
    /// The call needs the retained CSS class maps.
    pub(super) maps: bool,
    /// The call needs evaluated registrations.
    pub(super) description: bool,
    /// The call needs the latest shared binding payload.
    pub(super) bindings: bool,
}

impl Prerequisites {
    /// Match the inputs that replay installs before the requested call.
    pub(super) fn for_call(call: &Call) -> Self {
        let bindings = matches!(
            call,
            Call::BundleLive(_)
                | Call::RenderScreen(_)
                | Call::RenderComponent(_)
                | Call::RenderStory(_)
                | Call::RenderPage(_)
        );
        Self {
            maps: !matches!(call, Call::CssModules(_)),
            description: bindings || matches!(call, Call::Bindings(_)),
            bindings,
        }
    }

    /// Missing retained inputs never count as installed on a slot.
    pub(super) fn loaded(&self, state: &State, slot: &Slot, generation: &str) -> bool {
        (!self.maps || (state.maps.contains_key(generation) && slot.maps.contains(generation)))
            && (!self.description || slot.described.contains(generation))
            && (!self.bindings
                || state
                    .bindings
                    .get(generation)
                    .zip(slot.bindings.get(generation))
                    .is_some_and(|(retained, loaded)| Arc::ptr_eq(retained, loaded)))
    }
}

impl Pool {
    pub(super) fn seed_compilation(
        &self,
        slot: &mut Slot,
        request: &BundleRequest,
        attempt: &mut BundleAttempt,
    ) -> Result<bool> {
        let params = &request.params;
        let capture = request.capture.unwrap_or_default();
        let (stored, newest, mut candidate, fallback) = {
            let mut state = self.lock();
            let stored = state.recipes.seed(params, capture);
            let newest = stored.as_ref().and_then(|_| {
                state
                    .bundles
                    .iter()
                    .filter(|(_, retained)| same_settings(retained, params))
                    .max_by_key(|(id, _)| (state.epochs[*id], *id))
                    .map(|(id, _)| state.compiled[id].clone())
            });
            let candidates = state
                .bundles
                .iter()
                .filter(|(_, retained)| same_settings(retained, params))
                .filter_map(|(id, retained)| {
                    ReusableRecipe::new(
                        id.clone(),
                        retained.clone(),
                        state.modules[id].clone(),
                        state.compiled[id].clone(),
                    )
                    .filter(|recipe| recipe.compiled().reuse_evidence.reusable(capture))
                    .map(|recipe| (id, recipe))
                });
            let candidate = candidates
                .clone()
                .max_by_key(|(id, recipe)| {
                    (
                        recipe.compiled().reuse_evidence.captured(),
                        state.epochs[*id],
                        *id,
                    )
                })
                .map(|(id, recipe)| {
                    (
                        id.clone(),
                        Preparation::snapshot(&state, slot, id, false, false, false),
                        recipe.compiled().reuse_evidence.captured(),
                    )
                });
            let fallback = candidate
                .as_ref()
                .filter(|(_, _, captured)| *captured)
                .and_then(|_| {
                    candidates
                        .filter(|(_, recipe)| recipe.compiled().reuse_evidence.serve_edit())
                        .max_by_key(|(id, _)| (state.epochs[*id], *id))
                        .map(|(id, _)| {
                            (
                                id.clone(),
                                Preparation::snapshot(&state, slot, id, false, false, false),
                            )
                        })
                });
            (stored, newest, candidate, fallback)
        };
        let complete = stored.is_some() || candidate.is_some();
        let stored = stored.filter(|recipe| {
            newest
                .as_ref()
                .is_none_or(|live| !rules_out(&recipe.compiled, live, self.source_digests.as_ref()))
        });
        if stored
            .as_ref()
            .is_some_and(|recipe| !recipe.compiled.reuse_evidence.captured())
            && candidate.as_ref().is_some_and(|(_, _, captured)| *captured)
            && let Some((generation, preparation, _)) = candidate.take()
        {
            self.install_live(slot, attempt, &generation, preparation)?;
        }
        if let Some(recipe) = stored {
            self.install_released(slot, attempt, recipe)?;
        }
        if let Some((generation, preparation, _)) = candidate {
            self.install_live(slot, attempt, &generation, preparation)?;
        }
        if let Some((generation, preparation)) = fallback {
            self.install_live(slot, attempt, &generation, preparation)?;
        }
        Ok(complete)
    }

    pub(super) fn prepare(
        &self,
        slot: &mut Slot,
        generation: &str,
        maps_needed: bool,
        description_needed: bool,
        bindings_needed: bool,
    ) -> Result<()> {
        let preparation = {
            let state = self.lock();
            Preparation::snapshot(
                &state,
                slot,
                generation,
                maps_needed,
                description_needed,
                bindings_needed,
            )
        };
        self.restore(slot, generation, description_needed, preparation, false)
    }

    /// Send the calls that a preparation snapshot names, one at a time, quiet for a warm-up.
    pub(super) fn restore(
        &self,
        slot: &mut Slot,
        generation: &str,
        description_needed: bool,
        preparation: Preparation,
        quiet: bool,
    ) -> Result<()> {
        let Preparation {
            recipe,
            maps,
            bindings,
            epoch,
        } = preparation;
        if let Some(recipe) = recipe {
            self.prerequisite(
                slot,
                Call::RestoreGeneration(Box::new(RestoreGeneration {
                    generation: generation.into(),
                    params: recipe.params,
                    modules: recipe.modules,
                    compiled: recipe.compiled,
                })),
                quiet,
            )?;
            slot.generations.insert(generation.into(), epoch);
        }
        if let Some(maps) = maps {
            self.prerequisite(slot, Call::CssModules(maps), quiet)?;
            slot.maps.insert(generation.to_owned());
        }
        if description_needed && !slot.described.contains(generation) {
            self.prerequisite(
                slot,
                Call::Describe(Describe {
                    generation: generation.to_owned(),
                    storybook_entries: Default::default(),
                }),
                quiet,
            )?;
            slot.described.insert(generation.to_owned());
        }
        if let Some(bindings) = bindings {
            self.prerequisite(slot, Call::Bindings((*bindings).clone()), quiet)?;
            slot.bindings.insert(generation.to_owned(), bindings);
        }
        Ok(())
    }

    /// Send one call outside the request queue. Only a warm-up is quiet.
    pub(super) fn prerequisite(
        &self,
        slot: &mut Slot,
        call: Call,
        quiet: bool,
    ) -> Result<MethodResult> {
        if self.lock().stopped {
            return Err(Error::Cancelled);
        }
        let deadline = self.deadline(&call);
        slot.worker
            .request(&Request { id: 1, call, quiet }, deadline)
    }
}

/// The retained inputs that one preparation sends to a slot.
pub(super) struct Preparation {
    recipe: Option<Recipe>,
    maps: Option<CssModules>,
    bindings: Option<Arc<Bindings>>,
    epoch: u64,
}

struct Recipe {
    params: Bundle,
    compiled: Arc<CompiledGeneration>,
    modules: Arc<Vec<Module>>,
}

impl Preparation {
    /// Keep the recipe that this preparation restores until the attempt ends.
    pub(super) fn pin(&self, attempt: &mut BundleAttempt) {
        if let Some(recipe) = &self.recipe {
            attempt.pin(&recipe.compiled, &recipe.modules);
        }
    }

    /// Take the inputs that the slot lacks; the pool must retain each input that is needed.
    pub(super) fn snapshot(
        state: &State,
        slot: &Slot,
        generation: &str,
        maps_needed: bool,
        description_needed: bool,
        bindings_needed: bool,
    ) -> Self {
        let generation_needed = !slot.generations.contains_key(generation);
        let bindings = (description_needed && bindings_needed)
            .then(|| &state.bindings[generation])
            .filter(|bindings| {
                !slot
                    .bindings
                    .get(generation)
                    .is_some_and(|loaded| Arc::ptr_eq(loaded, bindings))
            })
            .cloned();
        Self {
            recipe: generation_needed.then(|| Recipe {
                params: state.bundles[generation].clone(),
                compiled: state.compiled[generation].clone(),
                modules: state.modules[generation].clone(),
            }),
            maps: (maps_needed && !slot.maps.contains(generation))
                .then(|| state.maps[generation].clone()),
            bindings,
            epoch: state.epochs[generation],
        }
    }
}

#[cfg(test)]
#[path = "_tests_/pool_preparation_tests.rs"]
mod pool_preparation_tests;

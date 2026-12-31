//! Graft sidecar fragments through authenticated marker and slot boundaries.

use std::cell::RefCell;
use std::collections::BTreeSet;
use std::rc::Rc;
use std::sync::Arc;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::html_tokens::ignore_warning_message;
use mokly_catalogue::numeric_warnings;
use mokly_model::axes::EntryKind;
use mokly_model::catalogue::EntryContent;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_model::usage::ComponentInputOwner;
use mokly_model::wire_decode;

use crate::composition::Engine;
use crate::context::Context;
use crate::diagnostic_code::Code;
use crate::error::{HtmlError, Result, invalid};
use crate::expansion::{After, Expansion, Mode, Placeholders};
use crate::fragment::{Fragment, FragmentRequest, RenderKind};
use crate::instance_names::numbered_warning;
use crate::javascript_request::{self, Invocation};
use crate::{fragment_rebase, fragment_validation, ignore_checks, markers, parse, relative_links};

impl Engine<'_> {
    pub(crate) fn javascript_fragment(
        &self,
        path: &str,
        kind: RenderKind,
        context: &Context,
    ) -> Result<(FragmentRequest, Fragment)> {
        let mut request = javascript_request::request(
            self.request,
            Invocation {
                path,
                kind,
                props: &context.props,
                ignore_enabled: context.ignore,
                slots: context.slots.keys().map(String::as_str).collect(),
            },
        )?;
        let Some(edits) = self.request.instance_edits else {
            let result = self.fragments.render(&request)?;
            return Ok((request, result));
        };
        if context.owner == ComponentInputOwner::Entry {
            // The keys of a root fragment are the keys of the view.
            request.instance_edits = edits.clone();
            let result = self.fragments.render(&request)?;
            return Ok((request, result));
        }
        // Only a render names the local keys of a nested fragment's instances, and an
        // edit can add an instance that has an edit too.
        loop {
            let result = self.fragments.render(&request)?;
            let applied = request.instance_edits.len();
            request.instance_edits.extend(fragment_rebase::local_edits(
                &result.instances,
                &result.slots,
                context,
                edits,
            ));
            if request.instance_edits.len() == applied {
                return Ok((request, result));
            }
        }
    }

    pub(crate) fn javascript_expansion(
        &mut self,
        path: &str,
        context: Arc<Context>,
        (request, mut result): (FragmentRequest, Fragment),
    ) -> Result<Expansion> {
        if let Some(failure) = result.story_failure {
            return Err(HtmlError::Runtime {
                source: RuntimeDiagnostic {
                    code: RuntimeCode::Render,
                    message: MessageText::new()
                        .input(&failure.story_id)
                        .fixed(fixed!(": "))
                        .input_lines(&failure.reason),
                },
            });
        }
        let entry = self
            .request
            .catalogue
            .model
            .entries
            .iter()
            .find(|entry| entry.metadata.path == path)
            .ok_or_else(|| {
                invalid(
                    Code::HtmlElement,
                    MessageText::from(fixed!("unknown JavaScript definition ")).input(path),
                )
            })?;
        let tokens = request.slots;
        self.styles.extend(result.styles.clone());
        self.resources.extend(result.resources.clone());
        self.repository_loads
            .extend(std::mem::take(&mut result.repository_loads));
        self.warnings.extend(result.warnings.clone());
        let page = entry.content.kind() == EntryKind::Page;
        let html = if page {
            DeliveredHtml::document(&result.html)
        } else {
            DeliveredHtml::fragment(&result.html)
        };
        let (mut nodes, checks) = parse::consumer(html);
        let removed = ignore_checks::filter_tree(&mut nodes);
        if page {
            let mut seen = BTreeSet::new();
            for (attribute, element) in removed {
                if seen.insert(attribute.clone()) {
                    self.warnings.push(Warning {
                        code: "html-ignore-attribute",
                        subject: WarningSubject::Entry(entry.metadata.path.clone()),
                        message: ignore_warning_message(&attribute, element.as_bytes()),
                    });
                }
            }
        }
        checks.validate(page)?;
        let own_component = matches!(self.request.entry.content, EntryContent::Component { .. })
            && request.entry_path == self.request.entry.metadata.path;
        let mut nodes = markers::attach(
            nodes,
            &result,
            self.request.catalogue,
            &mut self.ignore_ids,
            own_component.then_some(path),
        )?;
        relative_links::fragment(
            &mut nodes,
            &context.link_base,
            &result,
            &self.request.catalogue.model.entries,
        )?;
        fragment_validation::component_order(&nodes, &mut self.components);
        if !result.numbered_instances.is_empty() {
            self.warnings.extend(
                result
                    .instances
                    .iter()
                    .filter(|instance| result.numbered_instances.contains(&instance.key))
                    .map(|instance| {
                        let story = self.request.catalogue.model.entries.iter().any(|entry| {
                            entry.metadata.path == instance.component_id
                                && matches!(
                                    entry.content,
                                    EntryContent::Component {
                                        from_stories: true,
                                        ..
                                    }
                                )
                        });
                        let hint = if story {
                            fixed!("key")
                        } else {
                            fixed!("moklyInstance")
                        };
                        numbered_warning(instance, self.request.entry, hint)
                    }),
            );
        }
        fragment_rebase::rebase(
            &mut nodes,
            &mut result.instances,
            &mut result.slots,
            &context,
        );
        for instance in result.instances {
            if let Ok(props) = wire_decode::decode(&instance.props) {
                self.warnings.extend(numeric_warnings::for_invocation(
                    &props,
                    self.request.entry,
                    &instance.component_id,
                    &instance.id,
                ));
            }
            if let Some(existing) = self.instances.get(&instance.key) {
                if !context.replay
                    || existing.props_key != instance.props_key
                    || existing.component_id != instance.component_id
                    || existing.order != instance.order
                {
                    return Err(invalid(
                        Code::BuildInvalid,
                        fixed!("duplicate fragment instance input"),
                    ));
                }
            } else {
                self.instances.insert(instance.key.clone(), instance);
            }
        }
        for slot in result.slots {
            self.slots.entry(slot.key.clone()).or_insert(slot);
        }
        let placeholders = Rc::new(RefCell::new(Placeholders {
            tokens,
            seen: BTreeSet::new(),
        }));
        let mut expansion = Expansion::native(nodes, context);
        expansion.mode = Mode::Foreign(placeholders.clone());
        expansion.after.push(After::JavaScript {
            placeholders,
            component: matches!(entry.content, EntryContent::Component { .. })
                .then(|| path.to_owned()),
            page,
        });
        Ok(expansion)
    }
}

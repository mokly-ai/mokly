//! Registered component invocation, props, and logical input identity.

use std::sync::Arc;

use mokly_catalogue::numeric_warnings;
use mokly_catalogue::template_types::RegisteredElement;
use mokly_model::data::Props;
use mokly_model::diagnostic::AuthoringKind;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::material::{instance_key, props_key};
use mokly_model::message_text::MessageText;
use mokly_model::paths::is_path_segment;
use mokly_model::usage::{ComponentInputOwner, ComponentInstanceRecord, ComponentSourceLocation};
use mokly_model::wire_props;

use crate::composition::Engine;
use crate::context::Context;
use crate::diagnostic_code::Code;
use crate::error::{InternalError, Result, invalid};
use crate::expansion::{After, Expansion};
use crate::fragment::RenderKind;
use crate::instance_names::{first_available, numbered_warning};
use crate::props::{camel_case, coerce, schema_at, validate_prepared_for, value_at};
use crate::tree::{Element, Region, RegionKind};
use crate::{conditions, relative_links, source_locations};

impl Engine<'_> {
    #[tracing::instrument(name = "render.fragment", skip_all, err)]
    pub(crate) fn component(
        &mut self,
        mut element: Element,
        component: &RegisteredElement,
        context: &Context,
    ) -> Result<Expansion> {
        if self.stack.contains(&component.path) {
            return Err(invalid(
                Code::HtmlElement,
                cycle(&self.stack, &component.source_path),
            ));
        }
        let invocation = element.source.clone();
        let site = element.origin.clone();
        let target = match conditions::reserved(element.take("to"), context)? {
            Some(target) => Some(relative_links::destination(&target, &context.link_base)?),
            None => None,
        };
        let fragment = conditions::reserved(element.take("fragment"), context)?;
        element.take("slot");
        let explicit_id = conditions::reserved(element.take("mokly-instance"), context)?;
        let base = explicit_id
            .as_deref()
            .unwrap_or_else(|| component.path.rsplit('/').next().unwrap_or(&component.path));
        if (explicit_id.is_some() && !kebab(base))
            || (explicit_id.is_none() && !is_path_segment(base))
        {
            return Err(invalid(
                Code::HtmlAttribute,
                MessageText::from(fixed!("invalid component instance id \""))
                    .escaped_input(base, Escape::Debug)
                    .fixed(fixed!("\"")),
            ));
        }
        let mut props = Props::new();
        for attribute in &element.attributes {
            let name = camel_case(&attribute.name);
            let Some(schema) = component
                .prop_schema
                .properties
                .as_ref()
                .and_then(|properties| properties.get(&name))
            else {
                return Err(invalid(
                    Code::HtmlAttribute,
                    MessageText::from(fixed!("component "))
                        .input(&component.path)
                        .fixed(fixed!(" has no prop /"))
                        .input(&name),
                ));
            };
            let value = if let Some(reference) = attribute
                .value
                .strip_prefix('$')
                .filter(|_| !attribute.value.starts_with("$$"))
            {
                if schema_at(&context.schema, reference).is_none() {
                    return Err(invalid(
                        Code::HtmlProps,
                        MessageText::from(fixed!("undeclared prop reference ")).input(reference),
                    ));
                }
                value_at(&context.props, reference).cloned()
            } else {
                let Some(text) = conditions::attribute_value(&attribute.value, context)? else {
                    continue;
                };
                let text = text
                    .strip_prefix("$$")
                    .map_or_else(|| text.clone(), |rest| format!("${rest}"));
                Some(coerce(schema, &text).ok_or_else(|| {
                    invalid(
                        Code::HtmlAttribute,
                        MessageText::from(fixed!("component "))
                            .input(&component.path)
                            .fixed(fixed!(" prop /"))
                            .input(&name)
                            .fixed(fixed!(" rejects \""))
                            .escaped_input(&text, Escape::Debug)
                            .fixed(fixed!("\"")),
                    )
                })?)
            };
            if let Some(value) = value {
                props.insert(name, value);
            }
        }
        let validator = self
            .request
            .catalogue
            .prop_validators
            .get(&component.path)
            .ok_or_else(|| InternalError::MissingPropValidator {
                entry: component.path.clone(),
            })?;
        validate_prepared_for(validator, &props, &component.path, AuthoringKind::Html)?;
        let saved = (props_key(&props), props);
        let (id, (key, repeated, (props_digest, props))) = first_available(base, |id| {
            let key = instance_key(&context.owner, context.slot_key.as_deref(), id);
            let edited = self.edited_props(&key, component, &saved.1);
            let effective = edited.unwrap_or_else(|| saved.clone());
            let Some(record) = self.instances.get(&key) else {
                return Some((key, false, effective));
            };
            let replay = context.replay
                && record.props_key == effective.0
                && record.component_id == component.path
                && site
                    .as_ref()
                    .is_some_and(|site| self.invocation_sites.get(&key) == Some(site));
            replay.then_some((key, true, effective))
        });
        if props_digest != saved.0 {
            validate_prepared_for(validator, &props, &component.path, AuthoringKind::Html)?;
        }
        self.warnings.extend(numeric_warnings::for_invocation(
            &props,
            self.request.entry,
            &component.path,
            &id,
        ));
        if !repeated {
            let scope = format!("{:?}/{:?}", context.owner, context.slot_key);
            let order = self.orders.entry(scope).or_default();
            let record = ComponentInstanceRecord {
                key: key.clone(),
                id: id.clone(),
                component_id: component.path.clone(),
                owner: context.owner.clone(),
                slot_key: context.slot_key.clone(),
                order: *order,
                props: wire_props::encode(&props),
                props_key: props_digest.clone(),
                source: invocation.as_ref().map(|source| ComponentSourceLocation {
                    path: source.path.clone(),
                    line: source.line as u64,
                    column: source.column as u64,
                }),
            };
            if id != base {
                self.warnings.push(numbered_warning(
                    &record,
                    self.request.entry,
                    fixed!("mokly-instance"),
                ));
            }
            self.instances.insert(key.clone(), record);
            *order += 1;
            if let Some(site) = site {
                self.invocation_sites.insert(key.clone(), site);
            }
        }
        if !self.components.contains(&component.path) {
            self.components.push(component.path.clone());
        }
        let slots = self.supplied_slots(element.children, component, context, &key)?;
        let mut nested = Context {
            raw_text: false,
            link_base: component.link_base.clone(),
            replay: context.replay,
            props,
            schema: component.prop_schema.clone(),
            source: context.source.clone(),
            owner: ComponentInputOwner::Instance {
                instance_key: key.clone(),
            },
            slot_key: None,
            ignore: context.ignore,
            slots,
            declared_slots: component.slots.clone(),
        };
        self.stack.push(component.path.clone());
        let mut expansion =
            if let Some(template) = self.request.catalogue.templates.get(&component.path) {
                nested.source.path = template.source_path.clone();
                Expansion::native(source_locations::template(template)?, Arc::new(nested))
            } else {
                let fragment =
                    self.javascript_fragment(&component.path, RenderKind::Component, &nested)?;
                self.javascript_expansion(&component.path, Arc::new(nested), fragment)?
            };
        expansion.after.push(After::Component {
            region: Region {
                id: String::new(),
                kind: RegionKind::Instance {
                    path: component.path.clone(),
                    key,
                    local_id: id,
                    props_key: props_digest,
                },
            },
            target,
            fragment,
            source: invocation,
        });
        expansion.span = Some(tracing::Span::current());
        Ok(expansion)
    }

    /// The digest and the props of an instance whose props this render edits.
    fn edited_props(
        &self,
        key: &str,
        component: &RegisteredElement,
        saved: &Props,
    ) -> Option<(String, Props)> {
        let edit = self.request.instance_edits?.get(key)?;
        if edit.component_path != component.path {
            return None;
        }
        let mut props = saved.clone();
        edit.apply(&mut props);
        Some((props_key(&props), props))
    }
}

/// The words of a component cycle: each component path of the stack and the
/// path that closes the cycle as input, with Mokly's arrows between them as
/// fixed text.
fn cycle(stack: &[String], source: &str) -> MessageText {
    let mut message = MessageText::from(fixed!("component cycle: "));
    for (index, path) in stack.iter().enumerate() {
        if index > 0 {
            message.push_fixed(fixed!(" -> "));
        }
        message.push_input(path);
    }
    message.fixed(fixed!(" -> ")).input(source)
}

fn kebab(value: &str) -> bool {
    !value.is_empty()
        && value.split('-').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        })
}

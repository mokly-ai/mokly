//! Render one element and attach invocation coordinates to every failure.

use std::mem;
use std::sync::Arc;

use mokly_catalogue::template_render::HandleValue;
use mokly_catalogue::template_types::TagName;
use mokly_model::axes::Viewport;
use mokly_model::fixed;

use crate::composition::Engine;
use crate::context::Context;
use crate::diagnostic_code::Code;
use crate::error::{Result, invalid};
use crate::expansion::{After, Expansion};
use crate::source_locations::deferred_path_error;
use crate::tree::{Element, Node};
use crate::{callback_page, ignore_checks, relative_links};

impl Engine<'_> {
    pub(crate) fn element(
        &mut self,
        mut element: Element,
        context: Arc<Context>,
    ) -> Result<Expansion> {
        let viewport = match self.request.viewport {
            Viewport::Mobile => "mobile",
            Viewport::Desktop => "desktop",
        };
        ignore_checks::filter_attributes(&mut element);
        if !visible(&mut element, &context, viewport)? {
            return Ok(Expansion::ready(Vec::new(), context));
        }
        if element.name == "mokly-ignore-scope" {
            let enabled = match element.get("enabled") {
                Some("true") => true,
                Some("false") => false,
                _ => {
                    return Err(invalid(
                        Code::HtmlElement,
                        fixed!("mokly-ignore-scope enabled must be true or false"),
                    ));
                }
            };
            let mut nested = context.as_ref().clone();
            nested.ignore = enabled;
            return Ok(Expansion::native(element.children, Arc::new(nested)));
        }
        if element.name == "slot" {
            return self.slot(element, context);
        }
        if let Some(component) = TagName::new(&element.name, true)
            .component(|name| self.request.catalogue.elements.get(name).cloned())
        {
            return self.component(element, &component, &context);
        }
        if context.handles.is_none() {
            for attribute in &element.attributes {
                callback_page::check_expression(&attribute.value)?;
            }
        }
        if element.name == "mokly-ignore" {
            return self.ignore(element, context);
        }
        relative_links::element(&mut element, &context.link_base)?;
        let mut expansion = Expansion::native(mem::take(&mut element.children), context);
        expansion.after.push(After::Node(Node::Element(element)));
        Ok(expansion)
    }
}

fn visible(element: &mut Element, context: &Context, viewport: &str) -> Result<bool> {
    if let Some(value) = element.take("mokly-viewport") {
        if !matches!(value.as_str(), "mobile" | "desktop") {
            return Err(invalid(
                Code::HtmlAttribute,
                fixed!("mokly-viewport must be mobile or desktop"),
            ));
        }
        if value != viewport {
            return Ok(false);
        }
    }
    let handle = element
        .attribute_handles
        .resolve(context.handle_table(), "mokly-if");
    let Some(value) = element.take("mokly-if") else {
        return Ok(true);
    };
    match handle {
        Some(HandleValue::Condition(keep)) => Ok(*keep),
        Some(HandleValue::DeferredError { offset, reason }) => {
            Err(deferred_path_error(context, *offset, reason))
        }
        _ => {
            if context.handles.is_none()
                && let Some(path) = value.strip_prefix('$')
            {
                return Err(callback_page::undeclared(path));
            }
            Err(invalid(
                Code::HtmlProps,
                fixed!("mokly-if must name a declared boolean prop"),
            ))
        }
    }
}

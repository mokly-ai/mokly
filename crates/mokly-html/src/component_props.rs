//! Read literal props and verified template values for an HTML component call.

use mokly_catalogue::template_render::HandleValue;
use mokly_catalogue::template_types::RegisteredElement;
use mokly_model::data::Props;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::callback_page;
use crate::context::Context;
use crate::diagnostic_code::Code;
use crate::error::{Result, invalid};
use crate::props::{camel_case, coerce};
use crate::source_locations::deferred_path_error;
use crate::tree::Element;

#[cfg(test)]
#[path = "_tests_/component_prop_paths_tests.rs"]
mod component_prop_paths_tests;

pub(crate) fn invocation(
    element: &Element,
    component: &RegisteredElement,
    context: &Context,
) -> Result<Props> {
    let mut props = Props::new();
    for attribute in &element.attributes {
        if RegisteredElement::is_control_attribute(&attribute.name) {
            continue;
        }
        let handles = context.handle_table();
        let handle = element.attribute_handles.resolve(handles, &attribute.name);
        if matches!(handle, Some(HandleValue::OmitAttribute)) {
            continue;
        }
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
        let value = if let Some(HandleValue::Prop(value)) = handle {
            value.clone()
        } else if let Some(HandleValue::DeferredError { offset, reason }) = handle {
            return Err(deferred_path_error(context, *offset, reason));
        } else {
            let text = &attribute.value;
            if handles.is_none() {
                if let Some(path) = text.strip_prefix('$')
                    && !text.starts_with("$$")
                {
                    return Err(callback_page::undeclared(path));
                }
                callback_page::check_expression(text)?;
            }
            let text = if text.starts_with("$$") {
                &text[1..]
            } else {
                text
            };
            coerce(schema, text).ok_or_else(|| {
                invalid(
                    Code::HtmlAttribute,
                    MessageText::from(fixed!("component "))
                        .input(&component.path)
                        .fixed(fixed!(" prop /"))
                        .input(&name)
                        .fixed(fixed!(" rejects \""))
                        .escaped_input(text, Escape::Debug)
                        .fixed(fixed!("\"")),
                )
            })?
        };
        props.insert(name, value);
    }
    Ok(props)
}

pub(crate) fn control_attribute(
    element: &mut Element,
    name: &str,
    context: &Context,
) -> Result<Option<String>> {
    let value = element.take(name);
    if context.handles.is_none()
        && let Some(text) = &value
    {
        callback_page::check_expression(text)?;
    }
    Ok(value)
}

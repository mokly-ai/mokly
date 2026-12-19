//! Render catalogue templates and map their parsed elements to authored positions.

use std::borrow::Cow;
use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::html_input::HtmlShape;
use mokly_catalogue::template_render::{RenderedBody, TemplateError};
use mokly_catalogue::template_types::{SavedSlot, Template};
use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::composition::ComposeRequest;
use crate::context::{Context, RenderHandles};
use crate::diagnostic_code::Code;
use crate::error::{HtmlError, Result, invalid};
use crate::html_arena::RenderedSource;
use crate::parse_cache;
use crate::pipeline::{locator::Locator, runner};
use crate::tree::Node;

pub(crate) fn render_template(
    request: &ComposeRequest<'_>,
    template: &Template,
    context: &mut Context,
) -> Result<Vec<Node>> {
    let locator = Locator::authored(&template.source, &template.source_path);
    let locate = |offset| locator.locate(template.body_offset + offset);
    let body = match request
        .catalogue
        .render_template(template, &context.schema, &context.props)
    {
        Ok(body) => body,
        Err(error) => return Err(render_error(error, &locate)),
    };
    let key = template.parse_key(&body);
    parse_body(
        key,
        body,
        template.html().shape(),
        &template.source_path,
        &locate,
        context,
        false,
    )
}

pub(crate) fn render_slot(
    request: &ComposeRequest<'_>,
    slot: &SavedSlot,
    name: &str,
    supplier: &mut Context,
) -> Result<Vec<Node>> {
    let entry = request.entry;
    let locate = |offset| {
        request
            .catalogue
            .saved_slot_location(entry, name, slot, offset)
    };
    let template_name = slot.template_name(&entry.metadata.path, name);
    let body = match request.catalogue.render_saved_slot(
        &entry.metadata.path,
        name,
        slot,
        &supplier.schema,
        &supplier.props,
    ) {
        Ok(body) => body,
        Err(error) => return Err(render_error(error, &locate)),
    };
    let key = request
        .catalogue
        .saved_slot_parse_key(entry, name, slot, &body);
    parse_body(
        key,
        body,
        HtmlShape::Fragment,
        &template_name,
        &locate,
        supplier,
        true,
    )
}

fn parse_body(
    key: [u8; 32],
    body: RenderedBody,
    shape: HtmlShape,
    name: &str,
    locate: &dyn Fn(usize) -> SourceLocation,
    context: &mut Context,
    saved_slot: bool,
) -> Result<Vec<Node>> {
    let source = RenderedSource {
        body: &body,
        locate,
        name,
    };
    let parsed = parse_cache::shared()
        .register(key)
        .wait(&|| runner::rendered(shape, source, saved_slot));
    let nodes = parsed.read()?;
    let mut deferred_locations = BTreeMap::new();
    for offset in body.handles.deferred_offsets() {
        deferred_locations
            .entry(offset)
            .or_insert_with(|| locate(offset));
    }
    context.source = locate(0);
    context.handles = Some(Arc::new(RenderHandles {
        table: body.handles,
        deferred_locations,
    }));
    Ok(nodes)
}

pub(crate) fn deferred_path_error(context: &Context, offset: usize, reason: &str) -> HtmlError {
    let error = invalid(
        Code::HtmlProps,
        MessageText::from(fixed!("value path failed: ")).input(reason),
    );
    match context
        .handles
        .as_ref()
        .and_then(|handles| handles.deferred_locations.get(&offset))
    {
        Some(location) => error.at(location.clone()),
        None => error,
    }
}

fn render_error(failure: TemplateError, locate: &dyn Fn(usize) -> SourceLocation) -> HtmlError {
    let location = locate(failure.offset().unwrap_or(0));
    let mut message = MessageText::from(fixed!("template render failed: "));
    let (code, error) = match &failure {
        TemplateError::Props { source, .. } => (Code::HtmlProps, source),
        TemplateError::Syntax { source, .. }
        | TemplateError::Render { source, .. }
        | TemplateError::Fuel { source, .. } => (Code::HtmlTemplate, source),
        TemplateError::Forbidden { .. } => {
            return invalid(Code::HtmlTemplate, message.input(failure)).at(location);
        }
    };
    message.push_input(error.kind());
    if let Some(detail) = error.detail() {
        message.push_fixed(fixed!(": "));
        message.push_input(without_lowered_line(detail));
    }
    invalid(code, message).at(location)
}

/// MiniJinja can append the lowered line of an undefined value to its detail.
fn without_lowered_line(detail: &str) -> Cow<'_, str> {
    let Some((prefix, line)) = detail
        .strip_suffix(')')
        .and_then(|text| text.rsplit_once("from line "))
    else {
        return Cow::Borrowed(detail);
    };
    if line.is_empty() || !line.bytes().all(|byte| byte.is_ascii_digit()) {
        return Cow::Borrowed(detail);
    }
    if let Some(message) = prefix.strip_suffix(" (") {
        Cow::Borrowed(message)
    } else if let Some(message) = prefix.strip_suffix(", ") {
        Cow::Owned(format!("{message})"))
    } else {
        Cow::Borrowed(detail)
    }
}

/// Keep raw parser tests on the authored parse while production renders first.
#[cfg(test)]
pub(crate) fn template(template: &Template) -> Result<Vec<Node>> {
    crate::source_checks::validate(template.html(), false)?;
    Ok(crate::parse::html(template.located_html()))
}

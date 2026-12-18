//! Render catalogue templates and map their parsed elements to authored positions.

use std::sync::Arc;

use mokly_catalogue::html_input::HtmlShape;
use mokly_catalogue::template_render::TemplateError;
use mokly_catalogue::template_types::{SavedSlot, Template};
use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::composition::ComposeRequest;
use crate::context::Context;
use crate::diagnostic_code::Code;
use crate::error::{HtmlError, Result, invalid};
use crate::html_arena::RenderedSource;
use crate::pipeline::{locator::Locator, runner};
use crate::source_checks::SourceChecks;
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
    let source = RenderedSource {
        body: &body,
        locate: &locate,
        name: &template.source_path,
    };
    let checks = SourceChecks::new(&body.text, false);
    let nodes = runner::rendered(template.html().shape(), source, Some(&checks));
    checks.validate_rendered(|offset| locate(body.source_offset(offset).unwrap_or(0)))?;
    context.source = locate(0);
    context.handles = Some(Arc::new(body.handles));
    Ok(nodes)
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
    let source = RenderedSource {
        body: &body,
        locate: &locate,
        name: &template_name,
    };
    let nodes = runner::rendered(HtmlShape::Fragment, source, None);
    supplier.source = locate(0);
    supplier.handles = Some(Arc::new(body.handles));
    Ok(nodes)
}

fn render_error(failure: TemplateError, locate: &dyn Fn(usize) -> SourceLocation) -> HtmlError {
    let location = locate(failure.offset().unwrap_or(0));
    let (code, detail) = match &failure {
        TemplateError::Props { source, .. } => (Code::HtmlProps, source.to_string()),
        TemplateError::Syntax { source, .. }
        | TemplateError::Render { source, .. }
        | TemplateError::Fuel { source, .. } => (Code::HtmlTemplate, source.to_string()),
        TemplateError::Forbidden { .. } => (Code::HtmlTemplate, failure.to_string()),
    };
    invalid(
        code,
        MessageText::from(fixed!("template render failed: ")).input(detail),
    )
    .at(location)
}

/// Keep raw parser tests on the authored parse while production renders first.
#[cfg(test)]
pub(crate) fn template(template: &Template) -> Result<Vec<Node>> {
    crate::source_checks::validate(template.html(), false)?;
    Ok(crate::parse::html(template.located_html()))
}

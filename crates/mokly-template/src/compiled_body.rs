//! A compiled template and its per-render output forms.

use std::collections::BTreeSet;
use std::sync::Arc;

use minijinja::Environment;
use mokly_model::data::Props;
use mokly_model::material::{digest, props_key};
use mokly_model::prop_schema::PropSchema;

use crate::analysis::Analysis;
use crate::captured_tags::CapturedTags;
use crate::context::context;
use crate::dropped_ranges::DroppedRanges;
use crate::error::TemplateError;
use crate::handle_writer::HandleWriter;
use crate::html_layout::HtmlLayout;
use crate::render_choices::Choices;
use crate::render_pass;
use crate::render_scope::extend;
use crate::rendered::{OutputSpan, RenderedBody};
use crate::source_map::SourceMap;

pub(crate) struct Body {
    pub(crate) analysis: Analysis,
    pub(crate) map: SourceMap,
    pub(crate) dropped: DroppedRanges,
    pub(crate) private_name: Option<Arc<str>>,
    pub(crate) handle_key: Option<String>,
    pub(crate) has_choices: bool,
    pub(crate) has_prints: bool,
    pub(crate) layout: fn(&str) -> HtmlLayout,
    pub(crate) non_boolean_paths: Arc<BTreeSet<usize>>,
    pub(crate) schema: PropSchema,
    pub(crate) captured_tags: CapturedTags,
}

impl Body {
    pub(crate) fn render(
        &self,
        environment: &Environment<'_>,
        name: &str,
        props: &Props,
    ) -> Result<RenderedBody, TemplateError> {
        let template = match environment.get_template(name) {
            Ok(template) => template,
            Err(error) => return Err(TemplateError::render(error, &self.map)),
        };
        let private = self.private_name.as_ref();
        let handles = private
            .zip(self.handle_key.as_deref())
            .map(|(private, key)| {
                Arc::new(HandleWriter::new(
                    private,
                    key,
                    props,
                    &self.non_boolean_paths,
                ))
            });
        let choices = private
            .zip(self.handle_key.as_deref())
            .filter(|_| self.has_choices)
            .map(|(private, key)| {
                Arc::new(Choices::new(
                    private,
                    &digest(format!("{key}:{}", props_key(props)).as_bytes()),
                ))
            });
        let context = extend(
            context(props, &self.schema, private, handles.as_ref()),
            private,
            choices.as_ref(),
            handles.as_ref(),
        );
        let (mut text, rendered_spans) = match template.render_with_spans(context) {
            Ok(rendered) => rendered,
            Err(error) => return Err(TemplateError::render(error, &self.map)),
        };
        let mut spans = Vec::with_capacity(rendered_spans.len());
        for span in &rendered_spans {
            OutputSpan::append_minijinja(&mut spans, span, &self.map);
        }
        OutputSpan::join_dropped(&mut spans, &self.dropped);
        if let Some(marker) = &self.captured_tags.marker {
            render_pass::unmark_tag_starts(&mut text, &mut spans, marker);
        }
        let deferred = if self.has_prints || self.has_choices {
            render_pass::finish(&mut text, &mut spans, self.layout, choices.as_deref())?
        } else {
            Default::default()
        };
        let mut handles =
            handles.map_or_else(Default::default, |handles| handles.finish(&mut text));
        handles.append(deferred);
        Ok(RenderedBody {
            text,
            spans,
            handles,
            captured_tag_names: self.captured_tags.literal_names.clone(),
        })
    }
}

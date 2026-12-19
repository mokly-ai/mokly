//! Lower the existing prop and whole-attribute forms to MiniJinja source.

use std::collections::BTreeSet;
use std::ops::Range;
use std::sync::Arc;

use mokly_model::prop_schema::PropSchema;

use crate::analysis::InvalidCondition;
use crate::attribute_values::WholeValue;
use crate::captured_tags::CapturedTags;
use crate::error::TemplateError;
use crate::html_attributes::whole_values;
use crate::html_layout::CompileHtml;
use crate::lexer::Lexed;
use crate::source_map::{SourceMap, SourceWriter};
use crate::value_path::condition_error;

use self::output::{name_end, write_attribute, write_path, write_tag};
use self::prop_print::prop_rewrite;

mod output;
mod prop_print;
mod quoting;

pub(crate) use prop_print::explicit_prop_path;
pub(crate) use quoting::quote_value;

pub(crate) struct Lowered {
    pub(crate) text: String,
    pub(crate) map: SourceMap,
    pub(crate) private_name: Option<Arc<str>>,
    pub(crate) has_value_paths: bool,
    pub(crate) has_choices: bool,
    pub(crate) deferred_paths: Vec<usize>,
    pub(crate) invalid_conditions: Vec<InvalidCondition>,
    pub(crate) captured_tags: CapturedTags,
    pub(crate) component_names: BTreeSet<String>,
}

pub(crate) fn lower(
    source: &str,
    lexed: &Lexed<'_>,
    schema: &PropSchema,
    reject_props: bool,
    html: CompileHtml<'_>,
) -> Result<Lowered, TemplateError> {
    let private = lexed.private_name("__mokly");
    let capture = lexed.private_name("__mokly_attribute_name");
    let values = whole_values(source, lexed, html, &private);
    if reject_props && let Some(condition) = values.invalid_conditions.first() {
        return Err(condition_error(condition.offset));
    }
    let has_choices = !values.captured_prints.is_empty()
        || !values.ambiguous_text.is_empty()
        || values
            .attributes
            .iter()
            .any(|attribute| attribute.ambiguous);
    let deferred_paths = values
        .attributes
        .iter()
        .filter(|attribute| {
            attribute.ambiguous && matches!(attribute.value, WholeValue::Path { .. })
        })
        .map(|attribute| attribute.source.start)
        .collect();
    let attributes = values.attributes;
    let has_value_paths = attributes
        .iter()
        .any(|attr| matches!(attr.value, WholeValue::Path { .. }));
    let mut attributes = attributes.iter().peekable();
    let mut writer = SourceWriter::new(source, values.literal_edits);
    let mut cursor = 0;
    let mut capturing = false;
    let mut uses_private = has_value_paths;
    for tag in &lexed.tags {
        while let Some(attr) = attributes.next_if(|attr| attr.source.end <= tag.source.start) {
            cursor = write_path(
                &mut writer,
                cursor,
                attr,
                lexed,
                &private,
                capturing.then_some(&capture),
            );
            capturing = false;
        }
        if let Some(attr) = attributes.peek()
            && attr.dynamic_name
            && !capturing
            && (attr.source.start..name_end(attr)).contains(&tag.source.start)
        {
            writer.copy(cursor..attr.source.start);
            let start = writer.position();
            let open = format!("{{%\n with {capture} = none %}}{{%\n set {capture} %}}");
            let source = attr.source.start..attr.source.start;
            writer.replace(&open, source.clone());
            writer.tag(start, source, attr.source.start, attr.source.start);
            cursor = attr.source.start;
            capturing = true;
        }
        let rewritten = (!tag.statement)
            .then(|| prop_rewrite(source, tag, schema, &private))
            .flatten();
        if let Some(attribute) = attributes.next_if(|attr| {
            matches!(attr.value, WholeValue::Expression { opener, .. } if opener == tag.source.start)
        })
        {
            let start = if capturing {
                name_end(attribute)
            } else {
                attribute.source.start
            };
            writer.copy(cursor..start);
            let lowered_start = writer.position();
            write_attribute(
                &mut writer,
                attribute,
                tag,
                rewritten,
                &private,
                capturing.then_some(&capture),
                lexed,
            )?;
            writer.tag(
                lowered_start,
                start..attribute.source.end,
                tag.source.start,
                attribute.source.start,
            );
            cursor = attribute.source.end;
            capturing = false;
            uses_private = true;
        } else {
            let formatter = if tag.statement {
                None
            } else if contains(&values.ambiguous_text, tag.source.start) {
                Some("choice_mixed")
            } else if values.captured_prints.binary_search(&tag.source.start).is_ok() {
                Some("choice_print")
            } else if contains(&values.raw_text, tag.source.start) {
                Some("raw_text")
            } else if contains(&values.attribute_text, tag.source.start) {
                Some("attribute_text")
            } else {
                None
            };
            uses_private |= formatter.is_some() || rewritten.is_some();
            writer.copy(cursor..tag.source.start);
            write_tag(&mut writer, tag, rewritten, formatter.map(|name| (private.as_str(), name)));
            cursor = tag.source.end;
        }
    }
    for attr in attributes {
        cursor = write_path(
            &mut writer,
            cursor,
            attr,
            lexed,
            &private,
            capturing.then_some(&capture),
        );
        capturing = false;
    }
    writer.copy(cursor..source.len());
    let (text, map) = writer.finish();
    Ok(Lowered {
        text,
        map,
        private_name: uses_private.then(|| Arc::from(private)),
        has_value_paths,
        has_choices,
        deferred_paths,
        invalid_conditions: values.invalid_conditions,
        captured_tags: values.captured_tags,
        component_names: values.component_names,
    })
}

fn contains(ranges: &[Range<usize>], offset: usize) -> bool {
    let index = ranges.partition_point(|range| range.end <= offset);
    ranges
        .get(index)
        .is_some_and(|range| range.contains(&offset))
}

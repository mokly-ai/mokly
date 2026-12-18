//! Lower the existing prop and whole-attribute forms to MiniJinja source.

use std::ops::Range;
use std::sync::Arc;

use minijinja::machinery::parse_expr;
use mokly_model::prop_schema::PropSchema;

use crate::analysis::InvalidCondition;
use crate::error::TemplateError;
use crate::html_attributes::{Attribute, WholeValue, whole_values};
use crate::lexer::{Lexed, Tag};
use crate::source_map::{SourceMap, SourceWriter};
use crate::value_path::{condition_error, expression, is_prop_name};

pub(crate) struct Lowered {
    pub(crate) text: String,
    pub(crate) map: SourceMap,
    pub(crate) private_name: Option<Arc<str>>,
    pub(crate) has_value_paths: bool,
    pub(crate) invalid_conditions: Vec<InvalidCondition>,
}

pub(crate) fn lower(
    source: &str,
    lexed: &Lexed<'_>,
    schema: &PropSchema,
    reject_props: bool,
) -> Result<Lowered, TemplateError> {
    let private = lexed.private_name("__mokly");
    let capture = lexed.private_name("__mokly_attribute_name");
    let values = whole_values(source, lexed);
    if reject_props && let Some(condition) = values.invalid_conditions.first() {
        return Err(condition_error(condition.offset));
    }
    let attributes = values.attributes;
    let has_value_paths = attributes
        .iter()
        .any(|attr| matches!(attr.value, WholeValue::Path { .. }));
    let mut attributes = attributes.iter().peekable();
    let mut writer = SourceWriter::new(source);
    let mut cursor = 0;
    let mut capturing = false;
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
            let open = format!("{{% with {capture} = none %}}{{% set {capture} %}}");
            writer.replace(&open, attr.source.start..attr.source.start);
            cursor = attr.source.start;
            capturing = true;
        }
        let dashed = (!tag.statement)
            .then(|| dashed_path(source, tag, schema, &private))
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
            write_attribute(
                &mut writer,
                source,
                attribute,
                tag,
                dashed,
                &private,
                capturing.then_some(&capture),
            )?;
            writer.tag(
                start..attribute.source.end,
                tag.source.start,
                attribute.source.start,
            );
            cursor = attribute.source.end;
            capturing = false;
        } else {
            writer.tag(tag.source.clone(), tag.source.start, tag.source.start);
            let index = values.raw_text.partition_point(|range| range.end <= tag.source.start);
            if !tag.statement && values.raw_text.get(index).is_some_and(|range| range.contains(&tag.source.start)) {
                cursor = write_raw_text(&mut writer, cursor, tag, dashed, &private);
            } else if let Some((path, range)) = dashed {
                writer.copy(cursor..range.start);
                writer.replace(&path, range.clone());
                cursor = range.end;
            }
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
        private_name: (cursor != 0).then(|| Arc::from(private)),
        has_value_paths,
        invalid_conditions: values.invalid_conditions,
    })
}

fn name_end(attr: &Attribute<'_>) -> usize {
    attr.source.start + attr.name.len()
}

fn write_raw_text(
    writer: &mut SourceWriter<'_>,
    cursor: usize,
    tag: &Tag,
    dashed: Option<(String, Range<usize>)>,
    private: &str,
) -> usize {
    let start = tag.content.start;
    writer.copy(cursor..start);
    writer.replace(&format!(" {private}.raw_text(("), start..start);
    let end = write_expression(writer, tag, dashed);
    writer.replace(")) ", end..end);
    end
}

fn write_expression(
    writer: &mut SourceWriter<'_>,
    tag: &Tag,
    dashed: Option<(String, Range<usize>)>,
) -> usize {
    if let Some((path, range)) = dashed {
        writer.copy(tag.content.start..range.start);
        writer.replace(&path, range.clone());
        let end = range.end.max(tag.content.end);
        writer.copy(range.end..end);
        end
    } else {
        writer.copy(tag.content.clone());
        tag.content.end
    }
}

fn write_attribute(
    writer: &mut SourceWriter<'_>,
    source: &str,
    attr: &Attribute<'_>,
    tag: &Tag,
    dashed: Option<(String, Range<usize>)>,
    private: &str,
    capture: Option<&str>,
) -> Result<(), TemplateError> {
    if dashed.is_none()
        && let Err(error) = parse_expr(&source[tag.content.clone()])
    {
        return Err(TemplateError::Syntax {
            offset: Some(tag.source.start),
            source: error,
        });
    }
    let (start, call) = if let Some(capture) = capture {
        (
            name_end(attr),
            format!("{{% endset %}}{{{{ {private}.attribute({capture}, ("),
        )
    } else {
        (
            attr.source.start,
            format!("{{{{ {private}.attribute({}, (", quoted(attr.name)),
        )
    };
    writer.replace(&call, start..tag.content.start);
    let end = write_expression(writer, tag, dashed);
    let trim = matches!(attr.value, WholeValue::Expression { unquoted: true, .. })
        && source[end..tag.source.end].starts_with('-');
    let close = match (capture.is_some(), trim) {
        (true, true) => ")) }}{% endwith -%}",
        (true, false) => ")) }}{% endwith %}",
        (false, true) => ")) -}}",
        (false, false) => ")) }}",
    };
    writer.replace(close, end..attr.source.end);
    Ok(())
}

fn write_path(
    writer: &mut SourceWriter<'_>,
    cursor: usize,
    attr: &Attribute<'_>,
    lexed: &Lexed<'_>,
    private: &str,
    capture: Option<&str>,
) -> usize {
    let WholeValue::Path { path, kind } = &attr.value else {
        return cursor;
    };
    let (start, name, open, close) = if let Some(capture) = capture {
        (
            name_end(attr),
            capture.to_owned(),
            "{% endset %}",
            "{% endwith %}",
        )
    } else {
        (attr.source.start, quoted(attr.name), "", "")
    };
    let mut value = expression(path, private);
    if capture.is_some() {
        value = format!("({value} if {private}.reads_path({name}) else none)");
    }
    let offset = attr.source.start;
    let call =
        format!("{open}{{{{ {private}.handle({name}, {value}, \"{path}\", {offset}) }}}}{close}");
    let replacement = if lexed.in_raw(&attr.source) {
        format!("{{% endraw %}}{call}{{% raw %}}")
    } else {
        call
    };
    writer.copy(cursor..start);
    writer.replace(&replacement, start..attr.source.end);
    writer.value_path(start..attr.source.end, attr.source.start, *kind);
    attr.source.end
}

fn quoted(name: &str) -> String {
    let name = name.replace('\\', "\\\\").replace('"', "\\\"");
    format!("\"{name}\"")
}

fn dashed_path(
    source: &str,
    tag: &Tag,
    schema: &PropSchema,
    private: &str,
) -> Option<(String, Range<usize>)> {
    // A declared name ending in a hyphen can look like a whitespace-control marker.
    let end = tag.source.end - 2;
    let mut range = tag.content.start..end;
    if !dashed_prop(&source[range.clone()], schema) {
        range = tag.content.clone();
        if !dashed_prop(&source[range.clone()], schema) {
            return None;
        }
    }
    let text = &source[range.clone()];
    let path = text.trim_ascii();
    let start = range.start + text.len() - text.trim_ascii_start().len();
    let mut expression = format!("{private}.props");
    for part in path.split('.') {
        expression.push_str("[\"");
        expression.push_str(part);
        expression.push_str("\"]");
    }
    Some((expression, start..start + path.len()))
}

fn dashed_prop(text: &str, schema: &PropSchema) -> bool {
    let path = text.trim_ascii();
    if !path.contains('-') {
        return false;
    }
    let mut current = Some(schema);
    for part in path.split('.') {
        if !is_prop_name(part) {
            return false;
        }
        current = current.and_then(|schema| schema.properties.as_ref()?.get(part));
        if current.is_none() && part.contains('-') {
            return false;
        }
    }
    true
}

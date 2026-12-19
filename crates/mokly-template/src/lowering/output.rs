//! Write lowered prints and component value paths.

use std::ops::Range;

use minijinja::machinery::parse_expr;

use crate::error::TemplateError;
use crate::html_attributes::{Attribute, WholeValue};
use crate::lexer::{Lexed, Tag};
use crate::source_map::SourceWriter;
use crate::value_path::expression;

pub(super) fn name_end(attr: &Attribute<'_>) -> usize {
    attr.source.start + attr.name.len()
}

pub(super) fn write_tag(
    writer: &mut SourceWriter<'_>,
    tag: &Tag,
    rewritten: Option<(String, Range<usize>)>,
    formatter: Option<(&str, &str)>,
) {
    let lowered_start = writer.position();
    let start = tag.content.start;
    writer.copy(tag.source.start..start);
    writer.replace("\n", start..start);
    if let Some((private, formatter)) = formatter {
        writer.replace(&format!(" {private}.{formatter}(("), start..start);
    }
    let end = write_expression(writer, tag, rewritten);
    if formatter.is_some() {
        writer.replace(")) ", end..end);
    }
    writer.copy(end..tag.source.end);
    writer.tag(
        lowered_start,
        tag.source.clone(),
        tag.source.start,
        tag.source.start,
    );
}

fn write_expression(
    writer: &mut SourceWriter<'_>,
    tag: &Tag,
    rewritten: Option<(String, Range<usize>)>,
) -> usize {
    if let Some((path, range)) = rewritten {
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

pub(super) fn write_attribute(
    writer: &mut SourceWriter<'_>,
    attr: &Attribute<'_>,
    tag: &Tag,
    rewritten: Option<(String, Range<usize>)>,
    private: &str,
    capture: Option<&str>,
    lexed: &Lexed<'_>,
) -> Result<(), TemplateError> {
    let source = lexed.source();
    if rewritten.is_none()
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
            format!("{{%\n endset %}}{{{{\n {private}.attribute({capture}, ("),
        )
    } else {
        (
            attr.source.start,
            format!("{{{{\n {private}.attribute({}, (", quoted(attr.name)),
        )
    };
    let open = if lexed.in_raw(start) {
        "{% endraw %}"
    } else {
        ""
    };
    writer.replace(&format!("{open}{call}"), start..tag.content.start);
    let end = write_expression(writer, tag, rewritten);
    let trim = matches!(attr.value, WholeValue::Expression { unquoted: true, .. })
        && source[end..tag.source.end].starts_with('-');
    let close = match (capture.is_some(), trim) {
        (true, true) => ")) }}{%\n endwith -%}",
        (true, false) => ")) }}{%\n endwith %}",
        (false, true) => ")) -}}",
        (false, false) => ")) }}",
    };
    let reopen = if lexed.in_raw(attr.source.end) {
        "{% raw %}"
    } else {
        ""
    };
    writer.replace(&format!("{close}{reopen}"), end..attr.source.end);
    Ok(())
}

pub(super) fn write_path(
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
            "{%\n endset %}",
            "{%\n endwith %}",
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
        format!("{open}{{{{\n {private}.handle({name}, {value}, \"{path}\", {offset}) }}}}{close}");
    let open_raw = if lexed.in_raw(start) {
        "{% endraw %}"
    } else {
        ""
    };
    let close_raw = if lexed.in_raw(attr.source.end) {
        "{% raw %}"
    } else {
        ""
    };
    writer.copy(cursor..start);
    let lowered_start = writer.position();
    writer.replace(
        &format!("{open_raw}{call}{close_raw}"),
        start..attr.source.end,
    );
    writer.value_path(
        lowered_start,
        start..attr.source.end,
        attr.source.start,
        *kind,
    );
    attr.source.end
}

fn quoted(name: &str) -> String {
    let name = name.replace('\\', "\\\\").replace('"', "\\\"");
    format!("\"{name}\"")
}

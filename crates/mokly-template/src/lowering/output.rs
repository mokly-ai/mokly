//! Write lowered prints and component value paths.

use std::ops::Range;

use minijinja::machinery::parse_expr;

use crate::attribute_values::{Attribute, Fallback, WholeValue};
use crate::error::TemplateError;
use crate::lexer::{Lexed, Tag};
use crate::source_map::SourceWriter;
use crate::value_path::{expression, quoted as quoted_path};

pub(super) fn name_end(attr: &Attribute) -> usize {
    attr.name_end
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
    attr: &Attribute,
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
    let (start, name, end_capture) = if let Some(capture) = capture {
        (name_end(attr), capture.to_owned(), "{%\n endset %}")
    } else {
        (attr.source.start, quoted(&attr.name), "")
    };
    let method = if attr.ambiguous {
        "choice_attribute"
    } else {
        "attribute"
    };
    let call = format!("{end_capture}{{{{\n {private}.{method}({name}, (");
    let open = if lexed.in_raw(start) {
        "{% endraw %}"
    } else {
        ""
    };
    writer.replace(&format!("{open}{call}"), start..tag.content.start);
    let end = write_expression(writer, tag, rewritten);
    let trim = matches!(attr.value, WholeValue::Expression { unquoted: true, .. })
        && source[end..tag.source.end].starts_with('-');
    let ending = match (capture.is_some(), trim) {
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
    let arguments = match (&attr.fallback, attr.ambiguous) {
        (Fallback::Attribute { before, after }, true) => {
            let before = if capture.is_some() {
                format!("{name} ~ {}", quoted(&before[attr.name.len()..]))
            } else {
                quoted(before)
            };
            format!("), {before}, {}, {}", quoted(after), attr.source.start)
        }
        _ => ")".to_owned(),
    };
    writer.replace(
        &format!("{arguments}{}{reopen}", &ending[1..]),
        end..attr.source.end,
    );
    Ok(())
}

pub(super) fn write_path(
    writer: &mut SourceWriter<'_>,
    cursor: usize,
    attr: &Attribute,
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
        (attr.source.start, quoted(&attr.name), "", "")
    };
    let value = expression(path, private);
    let offset = attr.source.start;
    let argument = quoted_path(path);
    let handle = if let (Fallback::Path(authored), true) = (&attr.fallback, attr.ambiguous) {
        let root = path.split('.').next().unwrap_or_default();
        let value = expression(root, private);
        let authored = if capture.is_some() {
            format!("{name} ~ {}", quoted(&authored[attr.name.len()..]))
        } else {
            quoted(authored)
        };
        format!("{private}.choice_path({name}, {value}, {argument}, {authored}, {offset})")
    } else {
        format!("{private}.handle({name}, {value}, {argument}, {offset})")
    };
    let result = if capture.is_some() {
        let fallback = quoted_path(&format!("${path}"));
        format!(
            "{handle} if {private}.attribute_reads_path({name}, {}) else {private}.attribute({name}, {fallback})",
            if attr.component { "true" } else { "false" }
        )
    } else {
        handle
    };
    let call = format!("{open}{{{{\n {result} }}}}{close}");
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

fn quoted(value: &str) -> String {
    serde_json::to_string(value).unwrap_or_default()
}

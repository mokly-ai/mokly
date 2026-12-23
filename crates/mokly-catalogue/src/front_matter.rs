//! Exact front matter delimiters, shared by HTML and Markdown readers.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::diagnostic::{Code, Issue};
use crate::locations::at;
use crate::yaml;

/// Read a top-level string `name` from a closed YAML front matter block.
/// Return `None` when the bounded YAML reader rejects the block or the name is absent.
pub fn front_matter_name(text: &str) -> Option<String> {
    let header = split(text, "", false).ok()?.header?;
    let document = yaml::parse(header, "", 2).ok()?;
    document.value.get("name")?.as_str().map(str::to_owned)
}

/// Byte slices and offsets retain exact original source coordinates.
pub(crate) struct Block<'a> {
    pub(crate) header: Option<&'a str>,
    pub(crate) body: &'a str,
    pub(crate) body_offset: usize,
}

pub(crate) fn split<'a>(text: &'a str, path: &str, required: bool) -> Result<Block<'a>, Issue> {
    let bom = if text.starts_with('\u{feff}') {
        '\u{feff}'.len_utf8()
    } else {
        0
    };
    let source = &text[bom..];
    let mut offset = 0;
    let mut lines = source.split_inclusive('\n');
    let first = lines.next().unwrap_or("");
    if line(first) != "---" {
        if required {
            return Err(
                Issue::new(Code::HtmlFrontMatter, fixed!("missing front matter block"))
                    .at(at(path, text, bom)),
            );
        }
        return Ok(Block {
            header: None,
            body: source,
            body_offset: bom,
        });
    }
    offset += first.len();
    let header_start = offset;
    for item in lines {
        if line(item) == "---" {
            return Ok(Block {
                header: Some(&source[header_start..offset]),
                body: &source[offset + item.len()..],
                body_offset: bom + offset + item.len(),
            });
        }
        offset += item.len();
    }
    Err(Issue::new(
        if required {
            Code::HtmlFrontMatter
        } else {
            Code::DocumentFrontMatter
        },
        MessageText::new()
            .input(path)
            .fixed(fixed!(": front matter block is not closed")),
    )
    .at(at(path, text, bom)))
}

fn line(text: &str) -> &str {
    text.strip_suffix('\n')
        .unwrap_or(text)
        .strip_suffix('\r')
        .unwrap_or(text.strip_suffix('\n').unwrap_or(text))
}

#[cfg(test)]
#[path = "_tests_/front_matter_tests.rs"]
mod front_matter_tests;

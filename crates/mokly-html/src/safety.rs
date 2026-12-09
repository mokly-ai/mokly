//! Independent final allowlist for composed Markdown documents.

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use crate::diagnostic_code::Code;
use crate::error::{Result, invalid};
use crate::tree::{Element, Node};
use crate::{document_style, error, url_safety};

/// Validate the whole parsed document, including wrappers and its owned stylesheet.
///
/// The one stylesheet must equal the stylesheet of the document's own `route`,
/// inside the generated namespace, including that route's face addresses.
pub fn validate(nodes: &[Node], route: &str) -> Result<()> {
    let stylesheet = document_style::stylesheet(route);
    let mut styles = 0;
    for node in nodes {
        match node {
            Node::Doctype(_) | Node::Comment(_) => {}
            Node::Text(text) if text.trim().is_empty() => {}
            Node::Element(html) if html.name == "html" && html.is_html() => {
                attributes(html, |name, value| {
                    (name == "lang" && value == "en")
                        || (name == "style"
                            && matches!(value, "color-scheme: light" | "color-scheme: dark"))
                })?;
                for node in &html.children {
                    let Node::Element(element) = node else {
                        continue;
                    };
                    if element.name == "head" {
                        attributes(element, |_, _| false)?;
                        head(&element.children, &stylesheet, &mut styles)?;
                    } else if element.name == "body" {
                        attributes(element, |_, _| false)?;
                        body(&element.children, true)?;
                    } else {
                        return Err(element_error(element));
                    }
                }
            }
            Node::Element(element) => return Err(element_error(element)),
            _ => {
                return Err(invalid(
                    Code::BuildInvalid,
                    fixed!("unsafe rendered document: invalid outer structure"),
                ));
            }
        }
    }
    if styles != 1 {
        return Err(invalid(
            Code::BuildInvalid,
            fixed!("unsafe rendered document: the template must contain one owned stylesheet"),
        ));
    }
    Ok(())
}

fn head(nodes: &[Node], stylesheet: &str, styles: &mut usize) -> Result<()> {
    for node in nodes {
        if let Node::Element(element) = node {
            match element.name.as_str() {
                "title" | "style" => {
                    attributes(element, |_, _| false)?;
                    if element.name == "style" {
                        if !matches!(element.children.as_slice(), [Node::Text(css)] if css == stylesheet)
                        {
                            return Err(invalid(
                                Code::BuildInvalid,
                                fixed!(
                                    "unsafe rendered document: the template must contain one owned stylesheet"
                                ),
                            ));
                        }
                        *styles += 1;
                    }
                }
                "meta" => attributes(element, |name, value| {
                    (name == "charset" && value == "utf-8")
                        || (name == "name" && value == "viewport")
                        || (name == "content" && value == "width=device-width, initial-scale=1")
                })?,
                _ => return Err(element_error(element)),
            }
        }
    }
    Ok(())
}

fn body(nodes: &[Node], direct: bool) -> Result<()> {
    let mut pending: Vec<_> = nodes.iter().rev().map(|node| (node, direct)).collect();
    while let Some((node, direct)) = pending.pop() {
        let Node::Element(element) = node else {
            continue;
        };
        if !element.is_html() {
            return Err(element_error(element));
        }
        match element.name.as_str() {
            "main" if direct => attributes(element, |_, _| false)?,
            "p" | "blockquote" | "ul" | "li" | "hr" | "pre" | "em" | "strong" | "del" | "table"
            | "thead" | "tbody" | "tr" | "br" => attributes(element, |_, _| false)?,
            "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => attributes(element, |name, value| {
                name == "id"
                    && !value.is_empty()
                    && value
                        .chars()
                        .all(|c| c.is_alphanumeric() || c == '_' || c == '-')
            })?,
            "code" => attributes(element, |name, value| {
                name == "class" && value.starts_with("language-") && value.len() > 9
            })?,
            "ol" => attributes(element, |name, value| {
                name == "start"
                    && (1..=9).contains(&value.len())
                    && value.bytes().all(|c| c.is_ascii_digit())
            })?,
            "a" => {
                attributes(element, |name, _| {
                    matches!(name, "href" | "title" | "data-mokly-link")
                })?;
                if element.get("data-mokly-link").is_some() && element.navigation.is_none() {
                    return Err(invalid(
                        Code::BuildInvalid,
                        fixed!(
                            "unsafe rendered document: attribute data-mokly-link on <a> is not allowed"
                        ),
                    ));
                }
                url_attribute(element, fixed!("href"))?;
            }
            "img" => {
                attributes(element, |name, _| matches!(name, "src" | "alt" | "title"))?;
                url_attribute(element, fixed!("src"))?;
            }
            "th" | "td" => attributes(element, |name, value| {
                name == "align" && matches!(value, "left" | "center" | "right")
            })?,
            "input" => {
                attributes(element, |name, value| {
                    ((name == "checked" || name == "disabled") && value.is_empty())
                        || (name == "type" && value == "checkbox")
                })?;
                if element.get("disabled").is_none() {
                    return Err(invalid(
                        Code::BuildInvalid,
                        fixed!("unsafe rendered document: <input> must be disabled"),
                    ));
                }
                if element.get("type") != Some("checkbox") {
                    return Err(invalid(
                        Code::BuildInvalid,
                        fixed!("unsafe rendered document: <input> must have checkbox type"),
                    ));
                }
            }
            _ => return Err(element_error(element)),
        }
        pending.extend(element.children.iter().rev().map(|node| (node, false)));
    }
    Ok(())
}

fn attributes(element: &Element, permit: impl Fn(&str, &str) -> bool) -> Result<()> {
    for attribute in &element.attributes {
        if !permit(&attribute.name, &attribute.value) {
            return Err(invalid(
                Code::BuildInvalid,
                MessageText::from(fixed!("unsafe rendered document: attribute "))
                    .input(&attribute.name)
                    .fixed(fixed!(" on <"))
                    .input(&element.name)
                    .fixed(fixed!("> is not allowed")),
            ));
        }
    }
    Ok(())
}

/// Check one URL attribute. Its name is one of Mokly's words, so the
/// failure keeps it fixed.
fn url_attribute(element: &Element, name: Fixed) -> Result<()> {
    if let Some(url) = element.get(name.as_str())
        && !url_safety::allowed(url)
    {
        return Err(invalid(
            Code::BuildInvalid,
            url_safety::rejection_reason(name, &element.name, url),
        ));
    }
    Ok(())
}

fn element_error(element: &Element) -> error::HtmlError {
    invalid(
        Code::BuildInvalid,
        MessageText::from(fixed!("unsafe rendered document: element <"))
            .input(&element.name)
            .fixed(fixed!("> is not allowed")),
    )
}

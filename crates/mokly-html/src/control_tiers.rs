//! Accessible placement tiers for catalogue controls.

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use crate::tree::Element;

pub(crate) struct Tier {
    pub(crate) error: bool,
    /// The element and the attribute that make the tier, such as
    /// `<div role="button">`: the names and the value are authored, and the
    /// attribute name is Mokly's word unless it is an event handler.
    pub(crate) feature: MessageText,
    pub(crate) reason: Fixed,
}

/// What the feature of a tier shows besides the element name.
enum Shown<'a> {
    /// The element alone.
    Element,
    /// An authored inline event handler attribute, without its value.
    Handler(&'a str),
    /// An attribute that Mokly checks, with its value.
    Attribute(Fixed),
}

impl Tier {
    /// The words for a control inside this tier, such as
    /// `MockLink child control is inside <label>`.
    pub(crate) fn inside(&self) -> MessageText {
        MessageText::from(fixed!("MockLink child control is inside ")).append(self.feature.clone())
    }

    /// The words for this tier inside a control, with its reason.
    pub(crate) fn contained(&self) -> MessageText {
        MessageText::from(fixed!("MockLink child control contains "))
            .append(self.feature.clone())
            .fixed(fixed!("; "))
            .fixed(self.reason)
    }
}

const INTERACTIVE_ROLES: &[&str] = &[
    "button",
    "link",
    "checkbox",
    "combobox",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "radio",
    "searchbox",
    "slider",
    "spinbutton",
    "switch",
    "tab",
    "textbox",
    "treeitem",
];
const STRUCTURAL_ROLES: &[&str] = &[
    "gridcell",
    "listbox",
    "menu",
    "menubar",
    "radiogroup",
    "tablist",
    "tree",
    "treegrid",
];

pub(crate) fn ancestor(element: &Element) -> Option<Tier> {
    if matches!(element.name.as_str(), "a" | "area") {
        return Some(tier(element, true, Shown::Element, fixed!("")));
    }
    if editable(element) {
        return Some(tier(
            element,
            true,
            Shown::Attribute(fixed!("contenteditable")),
            fixed!(""),
        ));
    }
    if matches!(
        element.name.as_str(),
        "button" | "label" | "summary" | "object"
    ) {
        return Some(tier(element, false, Shown::Element, fixed!("")));
    }
    if media(element) {
        return Some(tier(
            element,
            false,
            Shown::Attribute(fixed!("controls")),
            fixed!(""),
        ));
    }
    if role(element, INTERACTIVE_ROLES) {
        return Some(tier(
            element,
            false,
            Shown::Attribute(fixed!("role")),
            fixed!(""),
        ));
    }
    None
}

pub(crate) fn descendant(element: &Element) -> Option<Tier> {
    if matches!(
        element.name.as_str(),
        "a" | "area"
            | "button"
            | "input"
            | "select"
            | "textarea"
            | "summary"
            | "details"
            | "label"
            | "iframe"
            | "object"
            | "embed"
    ) {
        return Some(nested_control(element));
    }
    if editable(element) {
        return Some(tier(
            element,
            true,
            Shown::Attribute(fixed!("contenteditable")),
            fixed!("remove the nested interactive element"),
        ));
    }
    if media(element) {
        return Some(tier(
            element,
            true,
            Shown::Attribute(fixed!("controls")),
            fixed!("remove the nested interactive element"),
        ));
    }
    if role(element, INTERACTIVE_ROLES) {
        return Some(tier(
            element,
            true,
            Shown::Attribute(fixed!("role")),
            fixed!("remove the nested interactive element"),
        ));
    }
    if let Some(attribute) = element.attributes.iter().find(|a| a.name.starts_with("on")) {
        return Some(tier(
            element,
            true,
            Shown::Handler(&attribute.name),
            fixed!("remove the inline event handler"),
        ));
    }
    if role(element, STRUCTURAL_ROLES) {
        return Some(tier(
            element,
            false,
            Shown::Attribute(fixed!("role")),
            fixed!("the role does not belong inside a link"),
        ));
    }
    if element.get("tabindex").is_some() {
        return Some(tier(
            element,
            false,
            Shown::Attribute(fixed!("tabindex")),
            fixed!("the link has an extra focus stop"),
        ));
    }
    None
}

/// The tier of an interactive element, or of another control, inside a
/// control.
pub(crate) fn nested_control(element: &Element) -> Tier {
    tier(
        element,
        true,
        Shown::Element,
        fixed!("remove the nested interactive element"),
    )
}

fn editable(element: &Element) -> bool {
    element
        .get("contenteditable")
        .is_some_and(|value| value != "false")
}
fn media(element: &Element) -> bool {
    matches!(element.name.as_str(), "audio" | "video") && element.get("controls").is_some()
}
fn role(element: &Element, roles: &[&str]) -> bool {
    element.get("role").is_some_and(|value| {
        value
            .split_ascii_whitespace()
            .any(|role| roles.contains(&role))
    })
}

fn tier(element: &Element, error: bool, shown: Shown<'_>, reason: Fixed) -> Tier {
    let feature = MessageText::from(fixed!("<")).input(&element.name);
    let feature = match shown {
        Shown::Element => feature.fixed(fixed!(">")),
        Shown::Handler(name) => feature.fixed(fixed!(" ")).input(name).fixed(fixed!(">")),
        Shown::Attribute(name) => {
            let feature = feature.fixed(fixed!(" ")).fixed(name).fixed(fixed!("=\""));
            attribute_value(feature, element.get(name.as_str()).unwrap_or("")).fixed(fixed!("\">"))
        }
    };
    Tier {
        error,
        feature,
        reason,
    }
}

/// Add an attribute value as it prints on one line: its words, split at white
/// space, joined by one space. The attribute form writes a white space
/// character as a space, so the first character of each run of white space
/// between two words prints as that space. Each other white space character
/// does not print, so a reader that hides secrets still matches the whole raw
/// value. A value with no other white space stays one part.
fn attribute_value(mut text: MessageText, value: &str) -> MessageText {
    let words = value.trim_start();
    left_out(&mut text, &value[..value.len() - words.len()]);
    let line = words.trim_end();
    let mut start = 0;
    let mut characters = line.char_indices().peekable();
    while let Some((index, character)) = characters.next() {
        if !character.is_whitespace() {
            continue;
        }
        let space = index + character.len_utf8();
        let mut end = space;
        while let Some((index, character)) = characters.next_if(|(_, next)| next.is_whitespace()) {
            end = index + character.len_utf8();
        }
        if end > space {
            text.push_escaped_input(&line[start..space], Escape::Attribute);
            left_out(&mut text, &line[space..end]);
            start = end;
        }
    }
    if start < line.len() {
        text.push_escaped_input(&line[start..], Escape::Attribute);
    }
    left_out(&mut text, &words[line.len()..]);
    text
}

/// Add white space of an attribute value that does not print, if any.
fn left_out(text: &mut MessageText, space: &str) {
    if !space.is_empty() {
        text.push_left_out(MessagePart::Input(space.to_owned()));
    }
}

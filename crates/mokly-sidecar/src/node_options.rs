//! Read the modules that `NODE_OPTIONS` names, with the quotes and options of Node.

use std::ops::Range;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// How Node looks up a module that an option names.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub(crate) enum PreloadKind {
    /// `--import` takes a module address.
    Import,
    /// `--loader` takes a module address too, and it runs the module in another way.
    Loader,
    /// `--require` takes a path.
    Require,
}

/// One module that Node loads before the program.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Preload {
    /// The lookup that the option uses.
    pub(crate) kind: PreloadKind,
    /// The name as Node reads it, without its quotes.
    pub(crate) name: String,
}

/// The value of `NODE_OPTIONS`, split into the parts that a base process changes.
#[derive(Debug)]
pub(crate) struct NodeOptions {
    text: String,
    places: Vec<Place>,
    /// The modules, in their order.
    pub(crate) preloads: Vec<Preload>,
    /// The options that change a lookup, as arguments of Node.
    pub(crate) lookup: Vec<String>,
}

/// The text that a new name replaces, and the option that stays in front of it.
#[derive(Debug)]
struct Place {
    /// The start of the option, which can be a token of its own.
    start: usize,
    span: Range<usize>,
    option: String,
}

/// What a base process loads for one module.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Change<'a> {
    /// The name as it is.
    Keep,
    /// Another address for it.
    Address(&'a str),
    /// Nothing.
    Remove,
}

struct Token {
    text: String,
    span: Range<usize>,
}

/// The options that change which file a name gives, without a value.
const LOOKUP_FLAGS: [&str; 5] = [
    "preserve-symlinks",
    "require-module",
    "experimental-require-module",
    "addons",
    "global-search-paths",
];

impl NodeOptions {
    /// Split a value, or return `None` when Node refuses it.
    pub(crate) fn parse(text: String) -> Option<Self> {
        let mut tokens = tokens(&text)?.into_iter().peekable();
        let (mut places, mut preloads) = (vec![], vec![]);
        let mut lookup = vec![];
        while let Some(token) = tokens.next() {
            let (option, joined) = match token.text.split_once('=') {
                Some((option, value)) if option.starts_with("--") => (option, Some(value)),
                _ => (token.text.as_str(), None),
            };
            let name = option.replace('_', "-");
            if lookup_flag(&name) {
                lookup.push(name);
                continue;
            }
            let kind = match name.as_str() {
                "--import" => Some(PreloadKind::Import),
                "--loader" | "--experimental-loader" => Some(PreloadKind::Loader),
                "--require" | "-r" => Some(PreloadKind::Require),
                "--conditions" | "-C" => None,
                _ => continue,
            };
            let start = token.span.start;
            let (value, place) = if let Some(value) = joined {
                let option = format!("{option}=");
                (
                    value.to_owned(),
                    Place {
                        start,
                        span: token.span,
                        option,
                    },
                )
            } else {
                let value = tokens.next_if(|next| !next.text.starts_with('-'))?;
                let escaped = value.text.strip_prefix('\\');
                let text = escaped.filter(|rest| rest.starts_with('-'));
                let name = text.unwrap_or(&value.text).to_owned();
                (
                    name,
                    Place {
                        start,
                        span: value.span,
                        option: String::new(),
                    },
                )
            };
            match kind {
                None => lookup.push(format!("--conditions={value}")),
                Some(kind) => {
                    preloads.push(Preload { kind, name: value });
                    places.push(place);
                }
            }
        }
        Some(Self {
            text,
            places,
            preloads,
            lookup,
        })
    }

    /// The inherited value.
    pub(crate) fn text(&self) -> &str {
        &self.text
    }

    /// The value with one change for each module.
    pub(crate) fn with_changes(&self, changes: &[Change<'_>]) -> String {
        let mut text = self.text.clone();
        for (place, change) in self.places.iter().zip(changes).rev() {
            match change {
                Change::Keep => {}
                Change::Address(address) => {
                    let token = quoted(&format!("{}{address}", place.option));
                    text.replace_range(place.span.clone(), &token);
                }
                Change::Remove => text.replace_range(place.start..place.span.end, ""),
            }
        }
        text
    }
}

/// Node splits at each space outside quotes. Inside quotes, a backslash takes the next character.
/// Quotes without a character give no token.
fn tokens(text: &str) -> Option<Vec<Token>> {
    let mut tokens: Vec<Token> = Vec::new();
    let (mut open, mut quotes) = (false, false);
    let mut first = None;
    let mut characters = text.char_indices();
    while let Some((start, mut character)) = characters.next() {
        let mut end = start + character.len_utf8();
        if character == ' ' && !quotes {
            (open, first) = (false, None);
            continue;
        }
        let begin = *first.get_or_insert(start);
        if character == '"' {
            quotes = !quotes;
        } else {
            if character == '\\' && quotes {
                let (next, escaped) = characters.next()?;
                character = escaped;
                end = next + escaped.len_utf8();
            }
            if !open {
                open = true;
                tokens.push(Token {
                    text: String::new(),
                    span: begin..end,
                });
            }
            tokens.last_mut()?.text.push(character);
        }
        if open {
            tokens.last_mut()?.span.end = end;
        }
    }
    (!quotes).then_some(tokens)
}

pub(crate) fn quoted(token: &str) -> String {
    if token.contains([' ', '"']) {
        format!("\"{}\"", token.replace('\\', "\\\\").replace('"', "\\\""))
    } else {
        token.to_owned()
    }
}

fn lookup_flag(option: &str) -> bool {
    let Some(name) = option.strip_prefix("--") else {
        return false;
    };
    LOOKUP_FLAGS.contains(&name.strip_prefix("no-").unwrap_or(name))
}

/// A path from a root, a Windows drive, or an address with a scheme names the same module in each
/// folder.
pub(crate) fn is_absolute(name: &str) -> bool {
    name.starts_with(['/', '\\'])
        || name.split_once(':').is_some_and(|(scheme, _)| {
            scheme.starts_with(|first: char| first.is_ascii_alphabetic())
                && scheme
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || b"+.-".contains(&byte))
        })
}

#[cfg(test)]
#[path = "_tests_/node_options_tests.rs"]
mod node_options_tests;

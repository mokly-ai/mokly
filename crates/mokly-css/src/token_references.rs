//! Read custom property references from authored CSS tokens.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::Range;

use cssparser::Token;

use crate::token_tree::Tokens;

/// Names read by a declaration list and the aliases that read each name.
#[derive(Default)]
pub(crate) struct DeclarationReaders {
    pub(crate) names: BTreeSet<String>,
    pub(crate) aliases: BTreeMap<String, BTreeSet<String>>,
    pub(crate) unreadable: bool,
}

impl DeclarationReaders {
    pub(crate) fn scan(&mut self, source: &str) {
        if !may_read_token(source) {
            return;
        }
        let tokens = Tokens::new(source);
        let mut remaining = tokens.root();
        let mut start = remaining.start;
        while let Some(index) = tokens.next(&mut remaining) {
            if matches!(tokens.nodes[index].token, Token::Semicolon) {
                self.declaration(&tokens, start..index);
                start = remaining.start;
            }
        }
        self.declaration(&tokens, start..remaining.end);
    }

    fn declaration(&mut self, tokens: &Tokens<'_>, mut range: Range<usize>) {
        let alias = tokens.next_significant(&mut range).and_then(|index| {
            let Token::Ident(name) = &tokens.nodes[index].token else {
                return None;
            };
            let colon = tokens.next_significant(&mut range)?;
            (custom_name(name) && matches!(tokens.nodes[colon].token, Token::Colon))
                .then_some(name.as_ref())
        });
        for index in range {
            if let Some(name) = var_name(tokens, index) {
                match name {
                    Some(name) => {
                        if let Some(alias) = alias {
                            self.aliases
                                .entry(name.to_owned())
                                .or_default()
                                .insert(alias.to_owned());
                        } else {
                            self.names.insert(name.to_owned());
                        }
                    }
                    None => self.unreadable = true,
                }
            }
        }
    }
}

/// A condition or opaque at-rule can use a custom property without `var()`.
pub(crate) fn opaque_names(source: &str, names: &mut BTreeSet<String>) -> bool {
    if !source.contains("--") && !may_read_token(source) {
        return false;
    }
    let tokens = Tokens::new(source);
    let mut unreadable = false;
    for (index, node) in tokens.nodes.iter().enumerate() {
        if let Token::Ident(name) = &node.token
            && custom_name(name)
        {
            names.insert(name.to_string());
        }
        unreadable |= matches!(var_name(&tokens, index), Some(None));
    }
    unreadable
}

/// Read a normalized custom declaration's name and value, including priority.
pub(crate) fn declared_value(source: &str) -> Option<(String, &str)> {
    let tokens = Tokens::new(source);
    let mut range = tokens.root();
    let name = tokens.next_significant(&mut range)?;
    let colon = tokens.next_significant(&mut range)?;
    match (&tokens.nodes[name].token, &tokens.nodes[colon].token) {
        (Token::Ident(name), Token::Colon) if custom_name(name) => {
            Some((name.to_string(), &source[tokens.nodes[colon].end..]))
        }
        _ => None,
    }
}

fn may_read_token(source: &str) -> bool {
    source.contains('\\')
        || source
            .as_bytes()
            .windows(4)
            .any(|bytes| bytes.eq_ignore_ascii_case(b"var("))
}

fn custom_name(name: &str) -> bool {
    name.starts_with("--") && name.len() > 2
}

/// Outer `None` skips tokens outside `var()` calls. Inner `None` marks an unreadable name.
/// Check the authored spelling before normalization decodes escapes.
fn var_name<'a>(tokens: &'a Tokens<'_>, index: usize) -> Option<Option<&'a str>> {
    let node = &tokens.nodes[index];
    let Token::Function(function) = &node.token else {
        return None;
    };
    if !function.eq_ignore_ascii_case("var") {
        return None;
    }
    let mut arguments = tokens.children(index);
    Some((|| {
        let name = &tokens.nodes[tokens.next_significant(&mut arguments)?];
        let Token::Ident(value) = &name.token else {
            return None;
        };
        let readable = custom_name(value)
            && !tokens.source[name.start..name.end].contains('\\')
            && tokens
                .next_significant(&mut arguments)
                .is_none_or(|next| matches!(tokens.nodes[next].token, Token::Comma));
        readable.then_some(value.as_ref())
    })())
}

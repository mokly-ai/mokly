//! Read custom property references from authored CSS tokens.

use std::collections::{BTreeMap, BTreeSet};
use std::iter;
use std::ops::Range;

use cssparser::Token;

use crate::token_tree::{Node, Tokens};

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
        let mut custom = None;
        while let Some(index) = tokens.next(&mut remaining) {
            let ends = match tokens.nodes[index].token {
                Token::Semicolon => {
                    self.declaration(&tokens, start..index);
                    true
                }
                Token::CurlyBracketBlock => !*custom.get_or_insert_with(|| {
                    header(&tokens, &mut (start..index)).is_some_and(custom_name)
                }),
                _ => false,
            };
            if ends {
                start = remaining.start;
                custom = None;
            }
        }
        self.declaration(&tokens, start..remaining.end);
    }

    /// Keep the names of a declaration unless CSS drops it. A `var()` call with no
    /// first argument can make an `if()` test false and leave the declaration valid.
    /// Another function can read a token without `var()`, so a call that names no
    /// property stays unreadable beside one.
    fn declaration(&mut self, tokens: &Tokens<'_>, mut range: Range<usize>) {
        let Some(property) = header(tokens, &mut range) else {
            return;
        };
        let mut names = BTreeSet::new();
        let mut unreadable = false;
        let mut nameless = false;
        let mut function = false;
        let mut conditional_end = range.start;
        for index in range {
            match var_name(tokens, index) {
                Some(VarName::Missing) if index >= conditional_end => return,
                Some(VarName::Missing | VarName::Invalid) => nameless = true,
                Some(VarName::Unreadable) => unreadable = true,
                Some(VarName::Name(name)) => {
                    names.insert(name.to_owned());
                }
                None => {
                    if let Token::Function(name) = &tokens.nodes[index].token {
                        function = true;
                        if name.eq_ignore_ascii_case("if") {
                            conditional_end = conditional_end.max(tokens.children(index).end);
                        }
                    }
                }
            }
        }
        self.unreadable |= unreadable || (nameless && function);
        if custom_name(property) {
            for name in names {
                self.aliases
                    .entry(name)
                    .or_default()
                    .insert(property.to_owned());
            }
        } else {
            self.names.extend(names);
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
        unreadable |= matches!(
            var_name(&tokens, index),
            Some(VarName::Missing | VarName::Invalid | VarName::Unreadable)
        );
    }
    unreadable
}

/// Read a normalized custom declaration's name and value, including priority.
pub(crate) fn declared_value(source: &str) -> Option<(String, &str)> {
    let tokens = Tokens::new(source);
    let mut range = tokens.root();
    let name = header(&tokens, &mut range).filter(|name| custom_name(name))?;
    Some((name.to_owned(), &source[tokens.offset(range.start)..]))
}

/// Take the property name and the colon that start a declaration.
/// A browser can skip a stray `}` before the name.
fn header<'a>(tokens: &'a Tokens<'_>, range: &mut Range<usize>) -> Option<&'a str> {
    let name = iter::from_fn(|| tokens.next_significant(range))
        .find(|index| !matches!(tokens.nodes[*index].token, Token::CloseCurlyBracket))?;
    let colon = tokens.next_significant(range)?;
    match (&tokens.nodes[name].token, &tokens.nodes[colon].token) {
        (Token::Ident(name), Token::Colon) => Some(name.as_ref()),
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

/// The first argument of a `var()` call.
enum VarName<'a> {
    /// A readable custom property name.
    Name(&'a str),
    /// No tokens. CSS drops the declaration.
    Missing,
    /// Plain tokens that are never one custom property name. The call reads only its fallback.
    Invalid,
    /// An escaped name, or a name that functions or a `{}` block give.
    Unreadable,
}

/// Classify the name of a `var()` call; `None` for any other token.
/// Check the authored spelling before normalization decodes escapes.
fn var_name<'a>(tokens: &'a Tokens<'_>, index: usize) -> Option<VarName<'a>> {
    let Token::Function(function) = &tokens.nodes[index].token else {
        return None;
    };
    if !function.eq_ignore_ascii_case("var") {
        return None;
    }
    let mut arguments = tokens.children(index);
    let argument: Vec<_> = iter::from_fn(|| tokens.next_significant(&mut arguments))
        .map(|index| &tokens.nodes[index])
        .take_while(|node| !matches!(node.token, Token::Comma))
        .collect();
    Some(match argument.as_slice() {
        [] => VarName::Missing,
        [
            Node {
                token: Token::Ident(name),
                start,
                end,
                ..
            },
        ] if custom_name(name) => {
            if tokens.source[*start..*end].contains('\\') {
                VarName::Unreadable
            } else {
                VarName::Name(name)
            }
        }
        nodes
            if nodes.iter().any(|node| {
                matches!(node.token, Token::Function(_) | Token::CurlyBracketBlock)
            }) =>
        {
            VarName::Unreadable
        }
        _ => VarName::Invalid,
    })
}

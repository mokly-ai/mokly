//! Retain both output forms until the HTML scanner chooses the token boundaries.

use std::ops::Range;
use std::sync::{Arc, Mutex, PoisonError};

use minijinja::{Error, ErrorKind, State, Value};

use crate::format::{attribute, attribute_text, raw_text, text_value};
use crate::handle_writer::HandleWriter;
use crate::rendered::HandleValue;
use crate::value_path::read;

#[derive(Debug)]
pub(crate) struct Choices {
    prefix: String,
    issued: Mutex<Vec<Issued>>,
}

#[derive(Debug)]
struct Issued {
    token: String,
    choice: Choice,
}

#[derive(Debug)]
enum Choice {
    Print {
        normal: String,
        raw: String,
        mixed: Option<String>,
    },
    Quote(Quote),
    Attribute {
        name: String,
        markup: Result<String, Error>,
        normal: String,
        raw: String,
        offset: usize,
        path: Option<String>,
    },
}

#[derive(Clone, Copy, Debug)]
pub(crate) enum Quote {
    Open,
    Escape,
    Close,
}

pub(crate) struct Occurrence {
    pub(crate) range: Range<usize>,
    pub(crate) in_tag: bool,
    pub(crate) markup: Result<String, Error>,
    pub(crate) normal: String,
    pub(crate) raw: String,
    pub(crate) offset: usize,
    pub(crate) handle: Option<DeferredHandle>,
}

pub(crate) struct DeferredHandle {
    pub(crate) start: usize,
    pub(crate) token: String,
    pub(crate) path: String,
    pub(crate) value: Arc<HandleValue>,
}

impl Choices {
    pub(crate) fn new(private: &str, seed: &str) -> Self {
        Self {
            prefix: format!("{private}:o{seed}:"),
            issued: Mutex::default(),
        }
    }

    pub(crate) fn print(
        &self,
        state: &mut State,
        value: &Value,
        mixed: bool,
    ) -> Result<Value, Error> {
        let normal = text_value(state, value)?;
        if normal.is_empty() {
            return Ok(Value::from(""));
        }
        let raw = raw_text(state, value)?
            .as_str()
            .unwrap_or_default()
            .to_owned();
        let mixed = mixed
            .then(|| attribute_text(state, value))
            .transpose()?
            .map(|value| value.as_str().unwrap_or_default().to_owned());
        Ok(self.issue(Choice::Print { normal, raw, mixed }))
    }

    pub(crate) fn quote(&self, part: Quote) -> Value {
        self.issue(Choice::Quote(part))
    }

    pub(crate) fn attribute(
        &self,
        state: &mut State,
        name: &str,
        value: &Value,
        before: &str,
        after: &str,
        offset: usize,
    ) -> Result<Value, Error> {
        let normal = format!("{before}{}{after}", text_value(state, value)?);
        let raw = format!(
            "{before}{}{after}",
            raw_text(state, value)?.as_str().unwrap_or_default()
        );
        let markup = attribute(state, name, value)
            .map(|value| value.as_str().unwrap_or_default().to_owned());
        Ok(self.issue(Choice::Attribute {
            name: name.to_owned(),
            markup,
            normal,
            raw,
            offset,
            path: None,
        }))
    }

    pub(crate) fn path(
        &self,
        state: &State,
        handles: &HandleWriter,
        path: PathChoice<'_>,
    ) -> Value {
        let PathChoice {
            name,
            root,
            path,
            authored,
            offset,
        } = path;
        let resolved = if let Some((_, keys)) = path.split_once('.') {
            read(&root, keys)
        } else {
            Ok(root)
        };
        let markup = resolved
            .and_then(|value| handles.attribute(state, name, &value, path, offset))
            .map(|value| value.as_str().unwrap_or_default().to_owned());
        self.issue(Choice::Attribute {
            name: name.to_owned(),
            markup,
            normal: authored.to_owned(),
            raw: authored.to_owned(),
            offset,
            path: Some(path.to_owned()),
        })
    }

    fn issue(&self, choice: Choice) -> Value {
        let mut issued = self.issued.lock().unwrap_or_else(PoisonError::into_inner);
        let index = issued.len();
        let token = format!("{}{index:x}!", self.prefix);
        let output = match &choice {
            Choice::Print { .. } | Choice::Quote(Quote::Escape) => token.clone(),
            Choice::Quote(Quote::Open) => format!("\"{token}"),
            Choice::Quote(Quote::Close) => format!("{token}\""),
            Choice::Attribute { name, .. } => format!("{name}=\"{token}\""),
        };
        issued.push(Issued { token, choice });
        Value::from_safe_string(output)
    }

    pub(crate) fn occurrences(&self, text: &str) -> Vec<Occurrence> {
        let issued = self.issued.lock().unwrap_or_else(PoisonError::into_inner);
        text.match_indices(&self.prefix)
            .filter_map(|(start, _)| {
                let rest = &text[start + self.prefix.len()..];
                let (index, _) = rest.split_once('!')?;
                let entry = issued.get(usize::from_str_radix(index, 16).ok()?)?;
                entry.choice.occurrence(text, start, &entry.token)
            })
            .collect()
    }
}

pub(crate) struct PathChoice<'a> {
    pub(crate) name: &'a str,
    pub(crate) root: Value,
    pub(crate) path: &'a str,
    pub(crate) authored: &'a str,
    pub(crate) offset: usize,
}

impl Choice {
    fn occurrence(&self, text: &str, start: usize, token: &str) -> Option<Occurrence> {
        let end = start + token.len();
        if text.get(start..end)? != token {
            return None;
        }
        match self {
            Self::Print { normal, raw, mixed } => Some(Occurrence {
                range: start..end,
                in_tag: mixed.is_some(),
                markup: Ok(mixed.as_ref().unwrap_or(normal).clone()),
                normal: normal.clone(),
                raw: raw.clone(),
                offset: 0,
                handle: None,
            }),
            Self::Quote(part) => {
                let mut range = start..end;
                if matches!(part, Quote::Open)
                    && let Some(quote) = start.checked_sub(1)
                    && text.as_bytes().get(quote) == Some(&b'"')
                {
                    range.start = quote;
                }
                if matches!(part, Quote::Close) && text.as_bytes().get(end) == Some(&b'"') {
                    range.end += 1;
                }
                let (markup, plain) = if matches!(part, Quote::Escape) {
                    ("&quot;", "\"")
                } else {
                    ("\"", "")
                };
                Some(Occurrence {
                    range,
                    in_tag: true,
                    markup: Ok(markup.to_owned()),
                    normal: plain.to_owned(),
                    raw: plain.to_owned(),
                    offset: 0,
                    handle: None,
                })
            }
            Self::Attribute {
                name,
                markup,
                normal,
                raw,
                offset,
                path,
            } => {
                let name_start = start.checked_sub(name.len() + 2)?;
                let valid = text.get(name_start..start)?.strip_suffix("=\"") == Some(name)
                    && text.as_bytes().get(end) == Some(&b'"');
                // Captured output can be transformed. When just the private token
                // survives, replace it with its text form too.
                let range = if valid {
                    name_start..end + 1
                } else {
                    start..end
                };
                let (markup, handle) = match (markup, path) {
                    (Err(error), Some(path)) if error.kind() != ErrorKind::OutOfFuel => {
                        let token = format!("{token}>");
                        let text = format!("{name}=\"{token}\"");
                        let value = Arc::new(HandleValue::DeferredError {
                            offset: *offset,
                            reason: error
                                .detail()
                                .map_or_else(|| error.to_string(), str::to_owned),
                        });
                        (
                            Ok(text),
                            Some(DeferredHandle {
                                start: name.len() + 2,
                                token,
                                path: format!("${path}"),
                                value,
                            }),
                        )
                    }
                    _ => (
                        markup.as_ref().cloned().map_err(|error| {
                            Error::new(error.kind(), error.detail().unwrap_or_default().to_owned())
                        }),
                        None,
                    ),
                };
                Some(Occurrence {
                    range,
                    in_tag: valid,
                    markup,
                    normal: normal.clone(),
                    raw: raw.clone(),
                    offset: *offset,
                    handle,
                })
            }
        }
    }
}

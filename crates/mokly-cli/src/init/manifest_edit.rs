//! Insert package properties without reserializing the consumer's JSON.

use serde_json::{Deserializer, value::RawValue};

use super::error::ManifestError;

/// The properties that setup reads or extends, with their source positions.
pub(super) struct Object<'a> {
    offset: usize,
    len: usize,
    properties: Vec<Property<'a>>,
}

struct Property<'a> {
    key: String,
    key_offset: usize,
    raw: &'a str,
    value_offset: usize,
}

impl<'a> Object<'a> {
    pub(super) fn parse(source: &'a str) -> Result<Self, ManifestError> {
        let raw = match serde_json::from_str::<&RawValue>(source) {
            Ok(raw) => raw.get(),
            Err(source) => return Err(ManifestError::Json(source)),
        };
        Self::read(raw, leading(source), "package.json")
    }

    pub(super) fn contains(&self, key: &str) -> bool {
        self.get(key).is_some()
    }

    pub(super) fn string(&self, key: &str) -> Option<String> {
        serde_json::from_str(self.get(key)?.raw).ok()
    }

    /// Read a string list when the property's JSON shape matches.
    pub(super) fn strings(&self, key: &str) -> Option<Vec<String>> {
        serde_json::from_str(self.get(key)?.raw).ok()
    }

    pub(super) fn section(&self, key: &'static str) -> Result<Option<Self>, ManifestError> {
        self.get(key)
            .map(|value| Self::read(value.raw, value.value_offset, key))
            .transpose()
    }

    fn get(&self, key: &str) -> Option<&Property<'a>> {
        self.properties
            .iter()
            .rev()
            .find(|property| property.key == key)
    }

    fn read(raw: &'a str, offset: usize, label: &'static str) -> Result<Self, ManifestError> {
        let Some(mut remaining) = raw.strip_prefix('{') else {
            return Err(ManifestError::Object(label));
        };
        let mut properties = Vec::new();
        while remaining.trim_start() != "}" {
            let key_offset = offset + raw.len() - remaining.len() + leading(remaining);
            let mut key = Deserializer::from_str(remaining).into_iter::<String>();
            let name = match key.next() {
                Some(Ok(name)) => name,
                Some(Err(source)) => return Err(ManifestError::Json(source)),
                None => return Err(ManifestError::Object(label)),
            };
            let Some(after_colon) = remaining[key.byte_offset()..]
                .trim_start()
                .strip_prefix(':')
            else {
                return Err(ManifestError::Object(label));
            };
            let value_offset = offset + raw.len() - after_colon.len() + leading(after_colon);
            let mut value = Deserializer::from_str(after_colon).into_iter::<&RawValue>();
            let node = match value.next() {
                Some(Ok(node)) => node.get(),
                Some(Err(source)) => return Err(ManifestError::Json(source)),
                None => return Err(ManifestError::Object(label)),
            };
            properties.push(Property {
                key: name,
                key_offset,
                raw: node,
                value_offset,
            });
            remaining = after_colon[value.byte_offset()..].trim_start();
            if let Some(after_comma) = remaining.strip_prefix(',') {
                remaining = after_comma;
            }
        }
        Ok(Self {
            offset,
            len: raw.len(),
            properties,
        })
    }
}

/// A field to insert, with either a string or a new object of strings.
pub(super) enum Field<'a> {
    Text(&'a str, &'a str),
    Group(&'a str, &'a [(&'a str, &'a str)]),
}

/// Changes are applied from the end so each source position stays valid.
pub(super) struct Editor<'a> {
    source: &'a str,
    newline: &'a str,
    unit: &'a str,
    insertions: Vec<(usize, String)>,
}

impl<'a> Editor<'a> {
    pub(super) fn new(source: &'a str, root: &Object<'_>) -> Self {
        let unit = root
            .properties
            .iter()
            .find_map(|property| indentation(source, property.key_offset))
            .filter(|indent| !indent.is_empty())
            .unwrap_or("  ");
        let newline = if source.contains("\r\n") {
            "\r\n"
        } else {
            "\n"
        };
        Self {
            source,
            newline,
            unit,
            insertions: Vec::new(),
        }
    }

    pub(super) fn insert(&mut self, object: &Object<'_>, fields: &[Field<'_>]) {
        if fields.is_empty() {
            return;
        }
        let last = object.properties.last();
        let position = last.map_or(object.offset + 1, |property| {
            property.value_offset + property.raw.len()
        });
        let object_source = &self.source[object.offset..object.offset + object.len];
        let multiline = object_source.contains('\n');
        let own_indent = line_indent(self.source, object.offset);
        let indent = last
            .and_then(|property| indentation(self.source, property.key_offset))
            .map_or_else(|| format!("{own_indent}{}", self.unit), str::to_owned);
        let separator = if multiline {
            format!("{}{indent}", self.newline)
        } else {
            String::new()
        };
        let colon = if multiline { ": " } else { ":" };
        let mut insertion = String::new();
        for (index, field) in fields.iter().enumerate() {
            if last.is_some() || index != 0 {
                insertion.push(',');
            }
            insertion.push_str(&separator);
            match field {
                Field::Text(key, value) => insertion.push_str(&property(key, value, colon)),
                Field::Group(key, values) => {
                    insertion.push_str(&quote(key));
                    insertion.push_str(colon);
                    insertion.push('{');
                    for (index, (key, value)) in values.iter().enumerate() {
                        if index != 0 {
                            insertion.push(',');
                        }
                        insertion.push_str(&separator);
                        if multiline {
                            insertion.push_str(self.unit);
                        }
                        insertion.push_str(&property(key, value, colon));
                    }
                    insertion.push_str(&separator);
                    insertion.push('}');
                }
            }
        }
        self.insertions.push((position, insertion));
    }

    pub(super) fn finish(mut self) -> String {
        let mut result = self.source.to_owned();
        self.insertions.sort_unstable_by_key(|(offset, _)| *offset);
        for (offset, insertion) in self.insertions.into_iter().rev() {
            result.insert_str(offset, &insertion);
        }
        result
    }
}

pub(super) fn quote(text: &str) -> String {
    serde_json::Value::String(text.to_owned()).to_string()
}

fn property(key: &str, value: &str, colon: &str) -> String {
    format!("{}{colon}{}", quote(key), quote(value))
}

fn leading(source: &str) -> usize {
    source.len() - source.trim_start().len()
}

fn indentation(source: &str, offset: usize) -> Option<&str> {
    let prefix = source[..offset].rsplit('\n').next()?;
    prefix
        .chars()
        .all(|character| matches!(character, ' ' | '\t'))
        .then_some(prefix)
}

fn line_indent(source: &str, offset: usize) -> &str {
    let prefix = source[..offset].rsplit('\n').next().unwrap_or("");
    &prefix[..prefix.len() - prefix.trim_start_matches([' ', '\t']).len()]
}

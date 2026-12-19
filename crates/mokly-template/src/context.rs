//! Convert plain props into the values used by MiniJinja.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use minijinja::value::{Enumerator, Object, ObjectExt, ObjectRepr, Serde};
use minijinja::{State, Value};
use mokly_model::data::{DataValue, Props};
use mokly_model::prop_schema::PropSchema;

use crate::format::{attribute, attribute_text, raw_text};
use crate::handle_writer::HandleWriter;
use crate::value_path::reads_path;

#[derive(Debug)]
struct Absent;

impl Object for Absent {
    fn repr(self: &Arc<Self>) -> ObjectRepr {
        ObjectRepr::Iterable
    }

    fn get_value(self: &Arc<Self>, _key: &Value) -> Option<Value> {
        Some(Value::from_dyn_object(Arc::clone(self)))
    }
}

pub(crate) fn is_absent(value: &Value) -> bool {
    value.downcast_object_ref::<Absent>().is_some()
}

/// A lookup can return an absent value without adding a key to the prop data.
#[derive(Debug)]
struct PropMap {
    supplied: BTreeMap<String, Value>,
    optional: BTreeSet<String>,
    absent: Value,
}

impl Object for PropMap {
    fn get_value(self: &Arc<Self>, key: &Value) -> Option<Value> {
        self.get_value_by_str(key.as_str()?)
    }

    fn get_value_by_str(self: &Arc<Self>, key: &str) -> Option<Value> {
        self.supplied
            .get(key)
            .cloned()
            .or_else(|| self.optional.contains(key).then(|| self.absent.clone()))
    }

    fn enumerate(self: &Arc<Self>) -> Enumerator {
        self.mapped_rev_key_value_enumerator(|map| {
            Box::new(
                map.supplied
                    .iter()
                    .map(|(key, value)| (Value::from(key.as_str()), value.clone())),
            )
        })
    }

    fn enumerator_len(self: &Arc<Self>) -> Option<usize> {
        Some(self.supplied.len())
    }
}

/// The private lookup exists only under a name chosen outside the body's authored identifiers.
#[derive(Debug)]
struct RenderContext {
    props: Arc<PropMap>,
    private_name: Arc<str>,
    private: Value,
}

impl Object for RenderContext {
    fn get_value(self: &Arc<Self>, key: &Value) -> Option<Value> {
        self.get_value_by_str(key.as_str()?)
    }

    fn get_value_by_str(self: &Arc<Self>, key: &str) -> Option<Value> {
        if key == self.private_name.as_ref() {
            Some(self.private.clone())
        } else {
            self.props.get_value_by_str(key)
        }
    }

    fn enumerate(self: &Arc<Self>) -> Enumerator {
        self.props.enumerate()
    }
}

pub(crate) fn context(
    props: &Props,
    schema: &PropSchema,
    private_name: Option<&Arc<str>>,
    handles: Option<&Arc<HandleWriter>>,
) -> Value {
    let props = Arc::new(object(props, Some(schema), &Value::from_object(Absent)));
    let Some(private_name) = private_name else {
        return Value::from_dyn_object(props);
    };
    let mut private = vec![
        ("props", Value::from_dyn_object(Arc::clone(&props))),
        ("attribute", Value::from_function(attribute)),
        ("attribute_text", Value::from_function(attribute_text)),
        ("raw_text", Value::from_function(raw_text)),
    ];
    if let Some(handles) = handles.cloned() {
        private.push(("reads_path", Value::from_function(reads_path)));
        private.push((
            "handle",
            Value::from_function(
                move |state: &State<'_, '_>,
                      name: &str,
                      value: &Value,
                      path: &str,
                      offset: usize| {
                    handles.attribute(state, name, value, path, offset)
                },
            ),
        ));
    }
    Value::from_object(RenderContext {
        props,
        private_name: Arc::clone(private_name),
        private: Value::from_pairs(private),
    })
}

fn object(props: &Props, schema: Option<&PropSchema>, absent: &Value) -> PropMap {
    let properties = schema.and_then(|schema| schema.properties.as_ref());
    let required = schema.and_then(|schema| schema.required.as_ref());
    let supplied = props
        .iter()
        .map(|(name, value)| {
            let schema = properties.and_then(|properties| properties.get(name));
            (name.clone(), convert(value, schema, absent))
        })
        .collect();
    let optional = properties
        .into_iter()
        .flat_map(|properties| properties.keys())
        .filter(|name| {
            !props.contains_key(*name) && required.is_none_or(|keys| !keys.contains(*name))
        })
        .cloned()
        .collect();
    PropMap {
        supplied,
        optional,
        absent: absent.clone(),
    }
}

fn convert(value: &DataValue, schema: Option<&PropSchema>, absent: &Value) -> Value {
    match value {
        DataValue::Null => Value::from(()),
        DataValue::Boolean(value) => Value::from(*value),
        DataValue::Number(value) => Value::from(Serde(value)),
        DataValue::String(value) => Value::from(value.as_str()),
        DataValue::Array(values) => {
            let items = schema.and_then(|schema| schema.items.as_deref());
            Value::from_iter(values.iter().map(|value| convert(value, items, absent)))
        }
        DataValue::Object(props) => Value::from_object(object(props, schema, absent)),
    }
}

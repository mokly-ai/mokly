//! Additional private functions available to lowered attribute expressions.

use std::sync::Arc;

use minijinja::value::{Enumerator, Object, Rest, from_args};
use minijinja::{State, Value};

use crate::control_attributes::path_role;
use crate::handle_writer::HandleWriter;
use crate::render_choices::{Choices, PathChoice, Quote};
use crate::value_path::READ_PATH;

#[derive(Debug)]
struct Extended {
    base: Value,
    private: Arc<str>,
    functions: Value,
}

impl Object for Extended {
    fn get_value_by_str(self: &Arc<Self>, name: &str) -> Option<Value> {
        if name == self.private.as_ref() {
            Some(self.functions.clone())
        } else {
            self.base.as_object()?.get_value_by_str(name)
        }
    }

    fn enumerate(self: &Arc<Self>) -> Enumerator {
        self.base
            .as_object()
            .map_or(Enumerator::Empty, |value| value.enumerate())
    }
}

pub(crate) fn extend(
    base: Value,
    private: Option<&Arc<str>>,
    choices: Option<&Arc<Choices>>,
    handles: Option<&Arc<HandleWriter>>,
) -> Value {
    let Some(private) = private else {
        return base;
    };
    let functions = base.get_attr(private).unwrap_or_default();
    let reads_path =
        Value::from_function(|name: &str, component: bool| path_role(name, component).is_some());
    let mut fields: Vec<_> = [
        "props",
        "attribute",
        "attribute_text",
        "raw_text",
        "handle",
        READ_PATH,
    ]
    .into_iter()
    .filter_map(|name| Some((name, functions.get_attr(name).ok()?)))
    .collect();
    fields.push(("attribute_reads_path", reads_path));
    if let Some(choices) = choices.cloned() {
        let print = Arc::clone(&choices);
        fields.push((
            "choice_print",
            Value::from_function(move |state: &mut State, value: &Value| {
                print.print(state, value, false)
            }),
        ));
        let mixed = Arc::clone(&choices);
        fields.push((
            "choice_mixed",
            Value::from_function(move |state: &mut State, value: &Value| {
                mixed.print(state, value, true)
            }),
        ));
        let quote = Arc::clone(&choices);
        fields.push((
            "choice_quote",
            Value::from_function(move |part: usize| {
                let part = match part {
                    0 => Quote::Open,
                    1 => Quote::Escape,
                    _ => Quote::Close,
                };
                quote.quote(part)
            }),
        ));
        let attribute = Arc::clone(&choices);
        fields.push((
            "choice_attribute",
            Value::from_function(
                move |state: &mut State, name: &str, value: &Value, args: Rest<Value>| {
                    let (before, after, offset): (&str, &str, usize) = from_args(&args.0)?;
                    attribute.attribute(state, name, value, before, after, offset)
                },
            ),
        ));
        if let Some(handles) = handles.cloned() {
            fields.push((
                "choice_path",
                Value::from_function(
                    move |state: &State, name: &str, root: Value, args: Rest<Value>| {
                        let (path, authored, offset): (&str, &str, usize) = from_args(&args.0)?;
                        Ok::<_, minijinja::Error>(choices.path(
                            state,
                            &handles,
                            PathChoice {
                                name,
                                root,
                                path,
                                authored,
                                offset,
                            },
                        ))
                    },
                ),
            ));
        }
    }
    Value::from_object(Extended {
        base,
        private: Arc::clone(private),
        functions: Value::from_pairs(fields),
    })
}

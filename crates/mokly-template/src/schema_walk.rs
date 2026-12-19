//! Find declared object keys and array items through nested `anyOf` members.

use std::collections::BTreeMap;

use mokly_model::prop_schema::PropSchema;

use crate::analysis::{FreeName, NameUse};

impl FreeName {
    /// Return all declarations of the path, including those under `anyOf`.
    pub fn schema_at<'a>(&self, schema: &'a PropSchema) -> Option<Vec<&'a PropSchema>> {
        self.path.first()?;
        at(schema, self.path.iter().map(|key| Step::Key(key)))
    }

    /// Skip a possibly bound read when the prop schema has no fallback for its root.
    pub fn checked_usage(&self, schema: &PropSchema) -> Option<NameUse> {
        let NameUse::PossiblyBound(usage) = self.usage else {
            return Some(self.usage);
        };
        let root = self.path.first()?;
        at(schema, [Step::Key(root)]).map(|_| *usage)
    }
}

pub(crate) enum Step<'a> {
    /// Read an object property by name.
    Key(&'a str),
    /// Read a sequence item. The schema is the same for every index.
    Index,
}

#[derive(Default)]
pub(crate) struct Property<'a> {
    pub(crate) schemas: Vec<&'a PropSchema>,
    pub(crate) optional: bool,
}

pub(crate) fn properties<'a>(schemas: &[&'a PropSchema]) -> BTreeMap<&'a str, Property<'a>> {
    let mut properties = BTreeMap::<&str, Property<'a>>::new();
    for schema in schemas {
        visit(schema, &mut |node| {
            for (key, schema) in node.properties.iter().flatten() {
                let property = properties.entry(key).or_default();
                property.schemas.push(schema);
                property.optional |= node
                    .required
                    .as_ref()
                    .is_none_or(|required| !required.contains(key));
            }
        });
    }
    properties
}

pub(crate) fn children<'a>(schemas: &[&'a PropSchema], step: Step<'_>) -> Vec<&'a PropSchema> {
    let mut children = Vec::new();
    for schema in schemas {
        visit(schema, &mut |node| {
            let child = match step {
                Step::Key(key) => node.properties.as_ref().and_then(|keys| keys.get(key)),
                Step::Index => node.items.as_deref(),
            };
            children.extend(child);
        });
    }
    children
}

pub(crate) fn at<'a, 'key>(
    schema: &'a PropSchema,
    steps: impl IntoIterator<Item = Step<'key>>,
) -> Option<Vec<&'a PropSchema>> {
    let mut schemas = vec![schema];
    for step in steps {
        schemas = children(&schemas, step);
        if schemas.is_empty() {
            return None;
        }
    }
    Some(schemas)
}

fn visit<'a>(schema: &'a PropSchema, visitor: &mut impl FnMut(&'a PropSchema)) {
    visitor(schema);
    for member in schema.any_of.iter().flatten() {
        visit(member, visitor);
    }
}

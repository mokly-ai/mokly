//! Closed variants for every tagged schema of the document.

use mkc_live_interface::messages::{PresenceSignal, ServerSignal};
use mkc_live_interface::presence::PresenceEvent;
use utoipa::openapi::schema::{AdditionalProperties, ArrayItems, SchemaType, Type};
use utoipa::openapi::{OpenApi, RefOr, Schema};
use utoipa::{Modify, ToSchema};

/// Closes each object variant of every `oneOf` in the component schemas, because utoipa
/// does not propagate `deny_unknown_fields` to the variants of a tagged enum. A variant with
/// its own rule for other fields, such as a map, keeps it. The live messages stay open,
/// because their readers accept unknown fields during a rollout.
pub(super) struct ClosedTaggedVariants;

impl Modify for ClosedTaggedVariants {
    fn modify(&self, document: &mut OpenApi) {
        let Some(components) = &mut document.components else {
            return;
        };
        let open = [
            ServerSignal::name(),
            PresenceSignal::name(),
            PresenceEvent::name(),
        ];
        for (name, schema) in &mut components.schemas {
            if !open.iter().any(|open| open == name) {
                close(schema);
            }
        }
    }
}

/// Close the variants of each `oneOf` in the schema, inline schemas included.
fn close(schema: &mut RefOr<Schema>) {
    let RefOr::T(schema) = schema else {
        return;
    };
    match schema {
        Schema::OneOf(union) => {
            for variant in &mut union.items {
                if let RefOr::T(Schema::Object(object)) = variant
                    && object.schema_type == SchemaType::Type(Type::Object)
                {
                    object
                        .additional_properties
                        .get_or_insert_with(|| Box::new(AdditionalProperties::FreeForm(false)));
                }
                close(variant);
            }
        }
        Schema::Object(object) => object.properties.values_mut().for_each(close),
        Schema::Array(array) => {
            if let ArrayItems::RefOrSchema(items) = &mut array.items {
                close(items);
            }
        }
        Schema::AllOf(all) => all.items.iter_mut().for_each(close),
        Schema::AnyOf(any) => any.items.iter_mut().for_each(close),
        _ => {}
    }
}

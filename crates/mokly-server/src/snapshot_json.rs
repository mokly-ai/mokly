//! Canonical JSON for the Serve read model and its render capability.

use std::num::NonZeroU16;

use mokly_model::canonical;
use mokly_model::namespace::viewer;
use mokly_model::public_detail::{LiveDescriptorV3, RenderCapability};
use mokly_model::public_index::CatalogueReadModel;

use crate::assets::File;
use crate::backend::Documents;
use crate::json_delivery::CONTENT_TYPE;

pub(crate) fn live_descriptor(
    generation: String,
    render_token: &str,
    documents: &dyn Documents,
) -> File {
    let descriptor = LiveDescriptorV3 {
        schema_version: 3,
        generation,
        live_port: documents
            .live_port()
            .and_then(|port| NonZeroU16::new(port.number())),
        render: RenderCapability {
            url: format!("/{}", viewer("components/render")),
            token: render_token.into(),
            instances: Some(true),
        },
    };
    encode(&descriptor)
}

pub(crate) fn encode(value: &impl serde::Serialize) -> File {
    let text = canonical::to_string(value)
        .expect("The private Serve encoder receives only Mokly JSON shapes with string map keys");
    File {
        bytes: text.into_bytes().into(),
        content_type: CONTENT_TYPE.into(),
    }
}

#[tracing::instrument(name = "index.build", skip_all)]
pub(crate) fn encode_index(index: &CatalogueReadModel) -> File {
    encode(index)
}

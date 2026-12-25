//! Child references from an authored HTML or CSS resource.

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_css::{paths, syntax};
use mokly_html::parse;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::error::{Result, invalid};
use crate::reference_index::ReferenceEdge;
use crate::references::collect;

pub(crate) fn read(path: &str, bytes: &[u8]) -> Result<Vec<ReferenceEdge>> {
    if path.ends_with(".css") {
        let text = String::from_utf8_lossy(bytes);
        let mut edges = Vec::new();
        for reference in syntax::references(&text) {
            if reference.image_set_string && !paths::external(&reference.value) {
                return Err(invalid(
                    path,
                    MessageText::from(fixed!("image-set() string URL is unsupported in "))
                        .input(path)
                        .fixed(fixed!(": "))
                        .input(&reference.value)
                        .fixed(fixed!(
                            "; wrap the URL in url() so Mokly can validate and deliver the asset"
                        )),
                ));
            }
            edges.push(ReferenceEdge {
                url: reference.value,
                speculative: false,
            });
        }
        Ok(edges)
    } else if path.ends_with(".html") || path.ends_with(".htm") {
        Ok(collect(&parse::html(DeliveredHtml::document(
            &String::from_utf8_lossy(bytes),
        )))
        .into_iter()
        .map(|reference| ReferenceEdge {
            url: reference.url,
            speculative: reference.speculative,
        })
        .collect())
    } else {
        Ok(Vec::new())
    }
}

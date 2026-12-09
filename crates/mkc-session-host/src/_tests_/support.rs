//! Bodies shared by screen transport tests.

use http_body_util::{BodyExt, Empty};
use mokly_link::channel::LinkBody;

pub(crate) fn empty_body() -> LinkBody {
    Empty::new().map_err(|never| match never {}).boxed_unsync()
}

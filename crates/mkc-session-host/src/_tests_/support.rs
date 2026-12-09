//! Bodies shared by screen transport tests.

use crate::LinkBody;
use http_body_util::{BodyExt, Empty};

pub(crate) fn empty_body() -> LinkBody {
    Empty::new().map_err(|never| match never {}).boxed_unsync()
}

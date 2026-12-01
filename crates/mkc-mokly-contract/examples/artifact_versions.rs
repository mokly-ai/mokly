//! Write the receiver's artifact versions for the capture and smoke tools.

use mkc_mokly_contract::index::INDEX_VERSION;
use mkc_mokly_contract::inventory::MARKER_VERSION;
use mkc_mokly_contract::manifest::ENVELOPE_VERSION;
use serde_json::json;

fn main() -> Result<(), serde_json::Error> {
    let versions = json!({
        "envelope": ENVELOPE_VERSION,
        "marker": MARKER_VERSION,
        "index": INDEX_VERSION,
    });
    println!("{}", serde_json::to_string_pretty(&versions)?);
    Ok(())
}

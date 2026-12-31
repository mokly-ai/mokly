//! Browser compilation and validation shared by static builds and Serve.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::live_bundle::{BundleLiveParams, LivePartResult};
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::wire::MethodResult;

/// The validated results for the requested set of parts.
pub type Outcomes = Result<BTreeMap<u32, LivePartResult>, MessageText>;

/// Request browser files and refuse filenames outside the browser output namespace.
#[tracing::instrument(name = "live.compile", skip_all)]
pub fn compile(pool: &dyn SidecarPool, params: BundleLiveParams) -> Outcomes {
    match pool.request(Call::BundleLive(params)) {
        Ok(MethodResult::BundleLive(result)) => Ok(result
            .parts
            .into_iter()
            .map(|outcome| match &outcome {
                LivePartResult::Compiled {
                    part,
                    files,
                    modules,
                    unavailable,
                } => {
                    let names: BTreeSet<_> = files.iter().map(|file| file.name.as_str()).collect();
                    let valid_name = |name: &&str| {
                        (name.ends_with(".js") || name.ends_with(".mjs"))
                            && !name.starts_with("serve.")
                            && name
                                .as_bytes()
                                .first()
                                .is_some_and(u8::is_ascii_alphanumeric)
                            && name
                                .bytes()
                                .all(|byte| byte.is_ascii_alphanumeric() || b"-_.".contains(&byte))
                    };
                    if names.len() == files.len()
                        && names.iter().all(valid_name)
                        && modules.iter().all(|(handle, name)| {
                            !unavailable.contains_key(handle) && names.contains(name.as_str())
                        })
                    {
                        (*part, outcome)
                    } else {
                        (
                            *part,
                            LivePartResult::Failed {
                                part: *part,
                                diagnostic: "the sidecar returned invalid browser files".into(),
                            },
                        )
                    }
                }
                LivePartResult::Unsupported { part, .. } | LivePartResult::Failed { part, .. } => {
                    (*part, outcome)
                }
            })
            .collect()),
        Ok(_) => Err(fixed!("the sidecar gave an unexpected browser compile reply").into()),
        Err(error) => Err(error.text()),
    }
}

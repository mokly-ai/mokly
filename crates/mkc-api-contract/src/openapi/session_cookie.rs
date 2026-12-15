//! One shared session cookie header for every response that sets or clears it.

use utoipa::Modify;
use utoipa::openapi::header::HeaderBuilder;
use utoipa::openapi::{OpenApi, Ref, RefOr};

use super::operations::operations_mut;

/// Name of the shared header under `components.headers`.
const COMPONENT: &str = "SessionCookie";

/// The session cookie attributes of the authentication protocol.
const DESCRIPTION: &str = "Secure HttpOnly mkc_session cookie with Path=/, SameSite=Lax and no Domain attribute. Ordinary issuance uses Max-Age=2592000. Session rotation uses the time remaining until the existing absolute deadline. Sign-out clears the cookie with Max-Age=0. See docs/protocol/cloud/auth-sessions.md#sessions.";

/// Replaces each declared `Set-Cookie` response header with a reference to the
/// shared component, so every session response states the same cookie attributes.
pub(super) struct SessionCookie;

impl Modify for SessionCookie {
    fn modify(&self, document: &mut OpenApi) {
        let reference = format!("#/components/headers/{COMPONENT}");
        let mut declared = false;
        for operation in document.paths.paths.values_mut().flat_map(operations_mut) {
            for response in operation.responses.responses.values_mut() {
                if let RefOr::T(response) = response
                    && let Some(header) = response.headers.get_mut("Set-Cookie")
                {
                    *header = RefOr::Ref(Ref::new(reference.clone()));
                    declared = true;
                }
            }
        }
        if declared {
            document.components.get_or_insert_default().headers.insert(
                COMPONENT.to_owned(),
                RefOr::T(HeaderBuilder::new().description(Some(DESCRIPTION)).build()),
            );
        }
    }
}

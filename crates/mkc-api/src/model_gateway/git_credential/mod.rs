//! The API's Git credential route, which answers each running turn's own
//! scoped GitHub token.
//!
//! The route serves `POST /gateway/v1/git/credential` in front of the
//! embedded gateway, which keeps every other path under `/gateway`. A turn
//! token names no GitHub login; the turn's row names the starter's grant. The
//! route takes the starter's fresh user token from the gateway's token
//! source, so only the gateway refreshes a grant, and the user token never
//! leaves the API.

mod answer;
pub(crate) mod credentials;
mod mint;
pub(crate) mod route;

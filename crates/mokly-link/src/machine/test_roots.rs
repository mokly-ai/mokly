//! Test-only trust roots for local certificate tests.

use std::sync::Arc;

use futures_util::future::BoxFuture;
use rustls::pki_types::CertificateDer;
use url::Url;

use crate::socket::{LinkEnd, Socket};
use crate::wire::exchange::LinkToken;

use super::dial::{DialError, dial};
use super::{LinkCloser, LinkMachine, Machine, MachineHandler, StatusBoard};

impl LinkMachine {
    /// Add certificate authorities to the platform verifier for a local test.
    ///
    /// The system store and the bundled roots also apply.
    pub fn with_test_roots(roots: Vec<CertificateDer<'static>>) -> impl Machine {
        WithTestRoots(roots)
    }
}

struct WithTestRoots(Vec<CertificateDer<'static>>);

impl Machine for WithTestRoots {
    fn dial<'a>(
        &'a self,
        link_url: &'a Url,
        token: &'a LinkToken,
    ) -> BoxFuture<'a, Result<Box<dyn Socket>, DialError>> {
        Box::pin(dial(link_url, token, &self.0))
    }

    fn serve(
        &self,
        socket: Box<dyn Socket>,
        handler: Arc<dyn MachineHandler>,
        status: StatusBoard,
        closer: LinkCloser,
    ) -> BoxFuture<'static, LinkEnd> {
        LinkMachine.serve(socket, handler, status, closer)
    }
}

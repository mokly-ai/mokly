//! Test-only trust roots for local certificate tests.

use std::sync::Arc;

use futures_util::future::BoxFuture;
use rustls::pki_types::CertificateDer;

use crate::socket::{LinkEnd, Socket};
use crate::wire::exchange::DialTarget;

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
        target: &'a DialTarget,
    ) -> BoxFuture<'a, Result<Box<dyn Socket>, DialError>> {
        Box::pin(dial(target, &self.0))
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

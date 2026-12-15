//! Verify certificates before sending the authenticated WebSocket upgrade.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::sync::Arc;

use bytes::Bytes;
use futures_util::{SinkExt, StreamExt};
use mokly_link::machine::{DialError, LinkMachine, Machine};
use mokly_link::socket::Message;
use rcgen::{
    BasicConstraints, CertificateParams, CertifiedIssuer, DnType, ExtendedKeyUsagePurpose, IsCa,
    KeyPair, KeyUsagePurpose,
};
use rustls::ServerConfig;
use rustls::crypto::aws_lc_rs;
use rustls::pki_types::{CertificateDer, PrivatePkcs8KeyDer};
use time::{Duration, OffsetDateTime};
use tokio::net::TcpListener;
use tokio_rustls::TlsAcceptor;
use tokio_websockets::ServerBuilder;

use support::dial_target;

#[derive(Debug, PartialEq, Eq)]
enum Peer {
    TlsRejected,
    Upgraded,
}

#[tokio::test]
async fn secure_dial_sends_upgrade_only_after_certificate_and_hostname_verify() {
    for (case, name, trust, expected) in [
        ("trusted", "localhost", true, Peer::Upgraded),
        ("untrusted", "localhost", false, Peer::TlsRejected),
        ("wrong hostname", "other.example", true, Peer::TlsRejected),
    ] {
        let (acceptor, root) = test_certificate(name);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let target = dial_target(
            &format!("https://localhost:{port}/exchange"),
            &format!("wss://localhost:{port}/link?test=secure"),
            "test-bearer",
        );
        let trusted = LinkMachine::with_test_roots(vec![root]);
        let machine: &dyn Machine = if trust { &trusted } else { &LinkMachine };

        let client = async {
            let mut socket = machine.dial(&target).await?;
            Ok(socket.next().await)
        };
        let (peer, dial) = tokio::join!(accept_upgrade(listener, acceptor), client);
        let outcome = if expected == Peer::Upgraded {
            Ok(Some(Ok(Message::Binary(Bytes::from_static(b"secure")))))
        } else {
            Err(DialError::Unavailable {
                status: None,
                retry_after: None,
            })
        };
        assert_eq!(peer, expected, "{case}");
        assert_eq!(dial, outcome, "{case}");
    }
}

async fn accept_upgrade(listener: TcpListener, acceptor: TlsAcceptor) -> Peer {
    let (tcp, _) = listener.accept().await.unwrap();
    let Ok(tls) = acceptor.accept(tcp).await else {
        return Peer::TlsRejected;
    };
    let (request, mut socket) = ServerBuilder::new().accept(tls).await.unwrap();
    assert_eq!(request.uri(), "/link?test=secure");
    assert_eq!(request.headers()["authorization"], "Bearer test-bearer");
    socket
        .send(tokio_websockets::Message::binary(b"secure".as_slice()))
        .await
        .unwrap();
    Peer::Upgraded
}

fn test_certificate(name: &str) -> (TlsAcceptor, CertificateDer<'static>) {
    let now = OffsetDateTime::now_utc();
    let mut root = CertificateParams::default();
    root.not_before = now - Duration::hours(1);
    root.not_after = now + Duration::days(1);
    root.distinguished_name
        .push(DnType::CommonName, "Mokly Link Test CA");
    root.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    root.key_usages = vec![KeyUsagePurpose::KeyCertSign];
    let issuer = CertifiedIssuer::self_signed(root, KeyPair::generate().unwrap()).unwrap();

    let mut leaf = CertificateParams::new(vec![name.to_owned()]).unwrap();
    leaf.not_before = now - Duration::hours(1);
    leaf.not_after = now + Duration::hours(1);
    leaf.distinguished_name.push(DnType::CommonName, name);
    leaf.use_authority_key_identifier_extension = true;
    leaf.key_usages = vec![KeyUsagePurpose::DigitalSignature];
    leaf.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];
    let leaf_key = KeyPair::generate().unwrap();
    let leaf = leaf.signed_by(&leaf_key, &issuer).unwrap();
    let root = issuer.der().clone();
    let config = ServerConfig::builder_with_provider(Arc::new(aws_lc_rs::default_provider()))
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_no_client_auth()
        .with_single_cert(
            vec![leaf.der().clone()],
            PrivatePkcs8KeyDer::from(leaf_key.serialize_der()).into(),
        )
        .unwrap();
    (TlsAcceptor::from(Arc::new(config)), root)
}

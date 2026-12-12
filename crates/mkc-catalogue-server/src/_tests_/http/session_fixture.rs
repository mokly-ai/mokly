//! Session host HTTP fixture with injected access and replica services.

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;

use axum::Router;
use axum::http::request::Builder;
use axum::http::{Method, Request};
use mkc_domain::client_origins::AdmittedOrigins;
use mkc_session_host::access::ScreenAccessMock;
use mkc_store_interface::connect_socket::SessionScreenRoute;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::http::CatalogueHandler;
use crate::router::{RouterBuilder, RouterFactory, SessionHosts};
use crate::session_http::SessionHandler;
use crate::test_support::locations;

pub(super) const BRANCH: Uuid = Uuid::from_u128(0xab);
pub(super) const LINK: Uuid = Uuid::from_u128(0x12);
pub(super) const ADDRESS: SocketAddr = SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 8090);
pub(super) const APP: &str = "https://app.example.com";
pub(super) const FOREIGN: &str = "https://other.example.com";
pub(super) const RENDER: &str = "/mokly-viewer/components/render";
pub(super) const COOKIE: &str = "__Host-mkc_screens=signed";

pub(super) fn build_router(access: Unimock, replica: Unimock) -> Router {
    let locations = locations();
    let origins = AdmittedOrigins::new(locations.app_origin.clone(), false);
    RouterFactory {
        handler: Arc::new(CatalogueHandler {
            catalogue: Arc::new(Unimock::new(())),
            origins: origins.clone(),
        }),
        origins: origins.clone(),
        sessions: Some(SessionHosts {
            locations,
            handler: Arc::new(SessionHandler {
                access: Arc::new(access),
                replica: Arc::new(replica),
                origins,
            }),
        }),
    }
    .build()
    .unwrap()
}

pub(super) fn request(method: Method, path: &str) -> Builder {
    Request::builder().method(method).uri(path).header(
        "Host",
        format!("s-{BRANCH}.{}", locations().catalogue_domain),
    )
}

pub(super) fn authorized() -> Unimock {
    Unimock::new(
        ScreenAccessMock::authorize
            .each_call(matching!(&BRANCH, Some("signed")))
            .answers(&|_, _, _| {
                Ok(SessionScreenRoute {
                    link_id: LINK,
                    address: ADDRESS,
                })
            }),
    )
}

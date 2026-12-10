//! Screen and catalogue capabilities that use one signing key.

#![allow(clippy::unwrap_used)]

use mkc_domain::ids::{PublicationId, UserId};
use mkc_publications::capability::{Capability, CapabilityFactory, HmacCapabilityFactory};
use mkc_publications::error::Error;
use uuid::Uuid;

use super::{ScreenCapabilities, ScreenCapability};

const BRANCH: Uuid = Uuid::from_u128(1);
const USER: UserId = UserId(Uuid::from_u128(2));

#[test]
fn screen_capability_preserves_the_claim_and_refuses_a_changed_mac() {
    let signer = ScreenCapabilities::new(&"1".repeat(64)).unwrap();
    let claim = ScreenCapability {
        branch: BRANCH,
        user: USER,
        expires: 1_795_745_000,
    };
    let signed = signer.sign(claim);
    let (payload, _) = signed.rsplit_once('.').unwrap();
    assert_eq!(signer.verify(&signed), Some(claim));
    assert_eq!(
        signer.verify(&format!("{payload}.{}", "0".repeat(64))),
        None
    );
}

#[test]
fn catalogue_and_screen_capabilities_reject_each_others_valid_signatures() {
    let key = "6".repeat(64);
    let screen = ScreenCapabilities::new(&key).unwrap();
    let catalogue = HmacCapabilityFactory.create(&key).unwrap();
    let expires = 1_795_745_000;
    let screen_cookie = screen.sign(ScreenCapability {
        branch: BRANCH,
        user: USER,
        expires,
    });
    let catalogue_cookie = catalogue
        .sign(Capability {
            publication: PublicationId(BRANCH),
            user: USER,
            expires,
        })
        .unwrap();

    assert_eq!(screen.verify(&catalogue_cookie), None);
    assert!(matches!(
        catalogue.verify(&screen_cookie),
        Err(Error::Unauthorized)
    ));
}

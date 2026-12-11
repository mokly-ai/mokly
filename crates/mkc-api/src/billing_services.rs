//! Compose billing services after independent seat and meter verification.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_billing::lifecycle::{BillingLifecycle, SubscriptionLifecycle};
use mkc_billing::overage_price::{OverageVerification, OverageVerificationOutcome, check_overage};
use mkc_billing::overage_verification::{DatabaseOverageVerifier, OverageVerificationWorker};
use mkc_billing::overage_worker::{DatabaseOverageWorker, VerifiedOverageWorker};
use mkc_billing::prices::{PriceVerifier, ProviderPriceVerifier};
use mkc_billing::seats::worker::{DatabaseSeatReconciler, SeatReconciler};
use mkc_billing::worker::worker::{BillingDeliveryWorker, DatabaseBillingDeliveryWorker};
use mkc_config::billing::BillingSettings;
use mkc_config::settings::Settings;
use mkc_store_interface::store::Store;

use crate::billing::service::{BillingService, BillingServiceConfig, DatabaseBillingService};
use crate::billing_providers::BillingProviderFactory;
use crate::error::Result;

pub(crate) struct BillingServices {
    pub(crate) entitlements: Arc<dyn Entitlements>,
    pub(crate) lifecycle: Arc<dyn BillingLifecycle>,
    pub(crate) service: Option<Arc<dyn BillingService>>,
    pub(crate) delivery_worker: Option<Arc<dyn BillingDeliveryWorker>>,
    pub(crate) overage_worker: Option<Arc<dyn BillingDeliveryWorker>>,
    pub(crate) overage_verifier: Option<Arc<dyn OverageVerificationWorker>>,
    pub(crate) seat_worker: Option<Arc<dyn SeatReconciler>>,
}

impl BillingServices {
    pub(crate) fn create(
        factory: &dyn BillingProviderFactory,
        settings: &Settings,
        store: Arc<dyn Store>,
        runtime: Arc<dyn Runtime>,
    ) -> Result<Self> {
        let Some(config) = &settings.billing else {
            return Ok(Self {
                entitlements: Arc::new(DatabaseEntitlements::default()),
                lifecycle: Arc::new(SubscriptionLifecycle {
                    store,
                    provider: None,
                    runtime,
                    overage: None,
                }),
                service: None,
                delivery_worker: None,
                overage_worker: None,
                overage_verifier: None,
                seat_worker: None,
            });
        };
        let providers = factory.create(config)?;
        let prices = Arc::new(
            ProviderPriceVerifier {
                provider: providers.price_provider.clone(),
            }
            .verify(),
        );
        let initial_overage = check_overage(providers.price_provider.as_ref(), &prices);
        let verification = OverageVerification::new(initial_overage.clone());
        let metered_overage = metered_writes(config, &verification);
        let overage_verifier = matches!(initial_overage, OverageVerificationOutcome::Unanswered)
            .then(|| {
                Arc::new(DatabaseOverageVerifier::new(
                    providers.price_provider.clone(),
                    (*prices).clone(),
                    verification.clone(),
                )) as Arc<dyn OverageVerificationWorker>
            });
        let entitlements = Arc::new(DatabaseEntitlements::with_overage_verification(
            verification.clone(),
        ));
        let service = Arc::new(DatabaseBillingService::new(
            store.clone(),
            runtime.clone(),
            providers.provider.clone(),
            providers.verifier,
            prices.clone(),
            entitlements.clone(),
            BillingServiceConfig {
                app_origin: settings.app_origin.clone(),
                overage: metered_overage.clone(),
            },
        ));
        let delivery_worker = Arc::new(
            DatabaseBillingDeliveryWorker::new(
                store.clone(),
                runtime.clone(),
                providers.provider.clone(),
                prices.identities(),
            )
            .with_overage_verification(verification.clone()),
        );
        let overage_worker = {
            let worker = Arc::new(DatabaseOverageWorker {
                store: store.clone(),
                runtime: runtime.clone(),
                provider: providers.overage_provider,
                finalization_grace_seconds: config.finalization_grace_seconds,
            });
            let gated = Arc::new(VerifiedOverageWorker::new(worker, verification.clone()));
            Some(gated)
        };
        let seat_worker = prices.identities().map(|price_ids| {
            Arc::new(
                DatabaseSeatReconciler::new(
                    store.clone(),
                    runtime.clone(),
                    providers.provider.clone(),
                    price_ids,
                )
                .with_overage_verification(metered_overage),
            ) as Arc<dyn SeatReconciler>
        });
        Ok(Self {
            entitlements,
            lifecycle: Arc::new(SubscriptionLifecycle {
                store,
                provider: Some(providers.provider),
                runtime,
                overage: overage_worker.clone().map(|worker| worker as _),
            }),
            service: Some(service),
            delivery_worker: Some(delivery_worker),
            overage_worker: overage_worker.map(|worker| worker as _),
            overage_verifier,
            seat_worker,
        })
    }
}

/// The overage state of the two metered writes, Checkout's line and the seat
/// worker's add: the shared verification while the release value
/// `MKC_BILLING_OVERAGE_WRITES` is on, else a disabled state. The startup check,
/// the entitlements, the delivery and report workers and the deletion keep the
/// shared verification in both cases.
fn metered_writes(
    config: &BillingSettings,
    verification: &OverageVerification,
) -> OverageVerification {
    if config.overage_writes {
        verification.clone()
    } else {
        OverageVerification::disabled()
    }
}

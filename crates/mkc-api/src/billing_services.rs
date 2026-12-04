//! Compose billing services after independent seat and meter verification.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_billing::lifecycle::{BillingLifecycle, SubscriptionLifecycle};
use mkc_billing::overage_price::verify_overage;
use mkc_billing::overage_worker::DatabaseOverageWorker;
use mkc_billing::prices::{PriceVerifier, ProviderPriceVerifier};
use mkc_billing::seats::worker::{DatabaseSeatReconciler, SeatReconciler};
use mkc_billing::worker::worker::{BillingDeliveryWorker, DatabaseBillingDeliveryWorker};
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
                }),
                service: None,
                delivery_worker: None,
                overage_worker: None,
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
        let overage = verify_overage(providers.price_provider.as_ref(), &prices);
        let entitlements = Arc::new(DatabaseEntitlements::new(overage.is_some()));
        let service = Arc::new(DatabaseBillingService::new(
            store.clone(),
            runtime.clone(),
            providers.provider.clone(),
            providers.verifier,
            prices.clone(),
            entitlements.clone(),
            BillingServiceConfig {
                app_origin: settings.app_origin.clone(),
                overage_price_id: overage.as_ref().map(|verified| verified.price_id.clone()),
            },
        ));
        let delivery_worker = Arc::new(DatabaseBillingDeliveryWorker::new(
            store.clone(),
            runtime.clone(),
            providers.provider.clone(),
            prices.identities(),
        ));
        let overage_worker = overage.as_ref().map(|_| {
            Arc::new(DatabaseOverageWorker {
                store: store.clone(),
                runtime: runtime.clone(),
                provider: providers.provider.clone(),
            }) as Arc<dyn BillingDeliveryWorker>
        });
        let seat_worker = prices.identities().map(|price_ids| {
            Arc::new(
                DatabaseSeatReconciler::new(
                    store.clone(),
                    runtime,
                    providers.provider.clone(),
                    price_ids,
                )
                .with_overage(overage),
            ) as Arc<dyn SeatReconciler>
        });
        Ok(Self {
            entitlements,
            lifecycle: Arc::new(SubscriptionLifecycle {
                store,
                provider: Some(providers.provider),
            }),
            service: Some(service),
            delivery_worker: Some(delivery_worker),
            overage_worker,
            seat_worker,
        })
    }
}

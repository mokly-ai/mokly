//! Plain Host diagnostics for failures that the Git checkout reader reports.

use crate::connect::checkout::CheckoutError;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;

/// Give the fixed detail for a local checkout failure.
pub fn checkout_detail(error: &CheckoutError) -> Fixed {
    match error {
        CheckoutError::WorkTree => fixed!(
            "The host command requires a Git checkout. The configuration is outside a Git work tree."
        ),
        CheckoutError::Commit => fixed!("The host command requires a Git checkout with a commit."),
        CheckoutError::Repository | CheckoutError::ConfigPath => {
            fixed!("The host command could not read the configuration path in the Git work tree.")
        }
        CheckoutError::GitDirectory => fixed!("The host command could not read the Git directory."),
        CheckoutError::Branch => fixed!("The host command could not read the Git branch."),
    }
}

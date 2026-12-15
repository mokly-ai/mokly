//! Keychain and Credential Manager entries for individual receivers.

use keyring::{Entry, Error as KeyringError};

use crate::{Error, Login, Receiver, Result, Secrets};

fn entry(receiver: &Receiver) -> Result<Entry> {
    match Entry::new("mokly", receiver.origin()) {
        Ok(entry) => Ok(entry),
        Err(_) => Err(Error::Store),
    }
}

pub(crate) fn read(receiver: &Receiver, secrets: &mut Secrets) -> Result<Option<Login>> {
    let bytes = match entry(receiver)?.get_secret() {
        Ok(bytes) => bytes,
        Err(KeyringError::NoEntry) => return Ok(None),
        Err(_) => return Err(Error::Store),
    };
    let Ok(login) = serde_json::from_slice(&bytes) else {
        return Err(Error::Store);
    };
    secrets.read(&login);
    Ok(Some(login))
}

pub(crate) fn save(receiver: &Receiver, login: &Login) -> Result<()> {
    let Ok(bytes) = serde_json::to_vec(login) else {
        return Err(Error::Store);
    };
    match entry(receiver)?.set_secret(&bytes) {
        Ok(()) => Ok(()),
        Err(_) => Err(Error::Store),
    }
}

pub(crate) fn remove(receiver: &Receiver) -> Result<()> {
    match entry(receiver)?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
        Err(_) => Err(Error::Store),
    }
}

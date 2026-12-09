//! Compression and warning accounting shared by packed capture records.

use std::io::{BufWriter, Read, Write};
use std::mem;

use flate2::Compression;
use flate2::bufread::ZlibDecoder;
use flate2::write::ZlibEncoder;
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::message_text::{MessagePart, MessageText};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::allocation::{ExactBytes, block_bytes};
use crate::document_error::{CodecInternalError, CodecResult, Result};

pub(crate) fn pack<T: Serialize>(records: &T) -> Result<ExactBytes> {
    let mut encoder = ZlibEncoder::new(Vec::new(), Compression::fast());
    {
        let mut writer = BufWriter::new(&mut encoder);
        postcard::to_io(records, &mut writer).codec()?;
        writer.flush().codec()?;
    }
    Ok(ExactBytes::copy_from(encoder.finish().codec()?.as_slice()))
}

pub(crate) fn unpack<T: DeserializeOwned>(buffer: &ExactBytes) -> Result<T> {
    let mut decoder = ZlibDecoder::new(buffer.as_ref());
    let mut bytes = Vec::new();
    decoder.read_to_end(&mut bytes).codec()?;
    let (records, remaining) = postcard::take_from_bytes(&bytes).codec()?;
    if !remaining.is_empty() || !decoder.get_ref().is_empty() {
        return Err(CodecInternalError::InvalidLength.into());
    }
    Ok(records)
}

/// Account for the warning slice and its owned strings.
pub(crate) fn warning_bytes(warnings: &[Warning]) -> usize {
    block_bytes(mem::size_of_val(warnings))
        + warnings
            .iter()
            .map(
                |Warning {
                     code: _,
                     subject,
                     message,
                 }| {
                    let path = match subject {
                        WarningSubject::Route(path)
                        | WarningSubject::Entry(path)
                        | WarningSubject::Component(path)
                        | WarningSubject::Folder(path)
                        | WarningSubject::Configuration(path) => path,
                    };
                    block_bytes(path.capacity()) + message_bytes(message)
                },
            )
            .sum::<usize>()
}

/// Account for the blocks of one message. Its part list and each of its input
/// values is a separate allocation, so each one rounds to its own block.
fn message_bytes(message: &MessageText) -> usize {
    let inputs = || {
        message.parts().iter().map(|part| match part {
            MessagePart::Fixed(_) => 0,
            MessagePart::Input(value) => value.capacity(),
        })
    };
    let list = message.heap_bytes().saturating_sub(inputs().sum());
    block_bytes(list) + inputs().map(block_bytes).sum::<usize>()
}

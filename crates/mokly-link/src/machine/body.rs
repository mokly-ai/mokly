//! The HTTP/2 server body carries optional status write receipts.

use bytes::{Buf, Bytes};
use http_body_util::BodyExt;
use http_body_util::combinators::UnsyncBoxBody;

use crate::channel::{BodyError, LinkBody};

use super::status::StatusWrite;

pub(super) type ServerBody = UnsyncBoxBody<ServerData, BodyError>;

pub(super) fn server_body(body: LinkBody) -> ServerBody {
    body.map_frame(|frame| frame.map_data(ServerData::plain))
        .boxed_unsync()
}

pub(super) struct ServerData {
    bytes: Bytes,
    status_write: Option<StatusWrite>,
}

impl ServerData {
    fn plain(bytes: Bytes) -> Self {
        Self {
            bytes,
            status_write: None,
        }
    }

    pub(super) fn status(bytes: Bytes, receipt: StatusWrite) -> Self {
        Self {
            bytes,
            status_write: Some(receipt),
        }
    }

    /// Release the receipt when the encoder consumes the last byte. Dropping
    /// the buffer also releases it if HTTP/2 cancels the stream.
    fn check_written(&mut self) {
        if self.bytes.is_empty() {
            self.status_write = None;
        }
    }
}

impl Buf for ServerData {
    fn remaining(&self) -> usize {
        self.bytes.remaining()
    }

    fn chunk(&self) -> &[u8] {
        self.bytes.chunk()
    }

    fn advance(&mut self, count: usize) {
        self.bytes.advance(count);
        self.check_written();
    }

    fn copy_to_bytes(&mut self, len: usize) -> Bytes {
        let bytes = self.bytes.copy_to_bytes(len);
        self.check_written();
        bytes
    }
}

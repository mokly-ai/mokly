//! Limits and timers of the Mokly Connect link.

use std::time::Duration;

/// Current exchange protocol version.
pub const LINK_VERSION: u32 = 1;
/// Concurrent HTTP/2 streams that the machine accepts.
pub const MAX_STREAMS: u32 = 100;
/// Initial HTTP/2 window of each stream.
pub const STREAM_WINDOW: u32 = 1024 * 1024;
/// Initial HTTP/2 window shared by the streams of a connection.
pub const CONNECTION_WINDOW: u32 = 16 * 1024 * 1024;
/// Maximum HTTP/2 header list size in bytes.
pub const HEADER_LIST: u32 = 64 * 1024;
/// Maximum WebSocket message payload in bytes.
pub const MESSAGE_BYTES: usize = 1024 * 1024;
/// Maximum status line length in bytes, including LF.
pub const STATUS_LINE_BYTES: usize = 4 * 1024;
/// Maximum WebSocket close reason length in bytes.
pub const CLOSE_REASON_BYTES: usize = 123;
/// Time between host WebSocket pings.
pub const PING_INTERVAL: Duration = Duration::from_secs(25);
/// Time the host waits for a pong.
pub const PONG_TIMEOUT: Duration = Duration::from_secs(60);
/// Time the machine waits for a message from the host.
pub const FRAME_TIMEOUT: Duration = Duration::from_secs(60);

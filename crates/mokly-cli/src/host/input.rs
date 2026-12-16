//! Read requests on a thread that can stay blocked when the runtime ends.

use std::io::{self, BufRead};
use std::thread;

use tokio::sync::mpsc;

/// Open a stream of input lines. Closing the stream requests shutdown.
pub trait InputSource: Send + Sync {
    /// Open the input and return the channel that receives its lines.
    fn open(&self) -> io::Result<mpsc::Receiver<Vec<u8>>>;
}

/// Read the program's standard input on a dedicated thread.
pub struct StandardInput;

impl InputSource for StandardInput {
    fn open(&self) -> io::Result<mpsc::Receiver<Vec<u8>>> {
        let (send, receive) = mpsc::channel(16);
        thread::Builder::new()
            .name("mokly-host-stdin".into())
            .spawn(move || {
                let mut input = io::stdin().lock();
                loop {
                    let mut line = Vec::new();
                    if input.read_until(b'\n', &mut line).is_err() || !line.ends_with(b"\n") {
                        break;
                    }
                    if send.blocking_send(line).is_err() {
                        break;
                    }
                }
            })?;
        Ok(receive)
    }
}

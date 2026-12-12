//! Local HTTP listeners that stand for serve.

use std::ffi::OsStr;
use std::io::{BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

use mokly_mcp::serve::ServeOrigin;
use url::Url;

/// The path that each redirect of [`Redirecting`] names.
const MOVED: &str = "/moved";

/// A serve that answers `/moved` with 200 and an empty JSON object, and each
/// other path with a redirect to `/moved`. It counts each request, so a test
/// sees a followed redirect as a second request.
pub(super) struct Redirecting {
    address: SocketAddr,
    requests: Arc<AtomicUsize>,
}

impl Redirecting {
    /// Listen on a free port of 127.0.0.1, on a thread that runs until the
    /// test process ends.
    pub(super) fn start() -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let requests = Arc::new(AtomicUsize::new(0));
        let counted = requests.clone();
        thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                answer(&stream, &counted);
            }
        });
        Self { address, requests }
    }

    /// The origin of the listener.
    pub(super) fn origin(&self) -> ServeOrigin {
        origin(self.address)
    }

    /// The address of `path` on the listener.
    pub(super) fn url(&self, path: &str) -> Url {
        Url::parse(&format!("http://{}{path}", self.address)).unwrap()
    }

    /// The requests so far. Each one counts before its answer goes out.
    pub(super) fn requests(&self) -> usize {
        self.requests.load(Ordering::SeqCst)
    }
}

/// Read the head of one request, count it, and answer it.
fn answer(stream: &TcpStream, requests: &AtomicUsize) {
    let mut reader = BufReader::new(stream);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line).is_err() {
        return;
    }
    let mut line = String::new();
    loop {
        line.clear();
        match reader.read_line(&mut line) {
            Ok(0) | Err(_) => return,
            Ok(_) if line == "\r\n" => break,
            Ok(_) => {}
        }
    }
    requests.fetch_add(1, Ordering::SeqCst);
    let head = if request_line.split(' ').nth(1) == Some(MOVED) {
        "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: 2\r\nconnection: close\r\n\r\n{}"
    } else {
        "HTTP/1.1 302 Found\r\nlocation: /moved\r\ncontent-length: 0\r\nconnection: close\r\n\r\n"
    };
    let mut writer = stream;
    let _ = writer.write_all(head.as_bytes());
}

/// A serve whose connections the system takes and that never answers. It
/// never accepts, so no test waits on it.
pub(super) struct Silent {
    listener: TcpListener,
}

impl Silent {
    /// Listen on a free port of 127.0.0.1.
    pub(super) fn bind() -> Self {
        Self {
            listener: TcpListener::bind("127.0.0.1:0").unwrap(),
        }
    }

    /// The origin of the listener.
    pub(super) fn origin(&self) -> ServeOrigin {
        origin(self.listener.local_addr().unwrap())
    }

    /// The address of `path` on the listener.
    pub(super) fn url(&self, path: &str) -> Url {
        Url::parse(&format!("{}{path}", self.origin())).unwrap()
    }
}

/// The serve origin of a listener address.
pub(super) fn origin(address: SocketAddr) -> ServeOrigin {
    ServeOrigin::from_setting(Some(OsStr::new(&format!("http://{address}")))).unwrap()
}

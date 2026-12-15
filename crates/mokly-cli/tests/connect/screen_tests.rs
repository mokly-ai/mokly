//! Check screen forwarding and serve restarts through the real link.

use std::future::pending;
use std::pin::pin;
use std::time::Duration;

use bytes::Bytes;
use futures_util::{StreamExt, stream};
use http::{Method, Request, Response, StatusCode, Version};
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use hyper::body::Incoming;
use hyper::service::service_fn;
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::{ServeSource, ServeState};
use tokio::net::TcpListener;
use tokio::sync::{mpsc, oneshot};
use tokio_util::task::AbortOnDropHandle;

use super::doubles::{Running, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::{full, guarded, listen};
use super::run_tests::next_serve;

#[tokio::test]
async fn connect_forwards_streams_to_loopback_and_restarts_after_serve_exits() {
    guarded(async {
        let (observed, mut requests) = mpsc::unbounded_channel();
        let (release, response_reset) = oneshot::channel();
        let release = std::sync::Arc::new(std::sync::Mutex::new(Some(release)));
        let server = listen(service_fn(move |request: Request<Incoming>| {
            let observed = observed.clone();
            let release = release.clone();
            async move {
                let (parts, mut body) = request.into_parts();
                let first = body.frame().await.unwrap()?.into_data().unwrap();
                observed.send((parts, first)).unwrap();
                let rest = body.collect().await?.to_bytes();
                let close = SignalOnDrop(release.lock().unwrap().take());
                let stream =
                    stream::iter([Ok(Frame::data(Bytes::from_static(b"first response chunk")))])
                        .chain(stream::once(async move {
                            let _close = close;
                            pending().await
                        }));
                Ok(Response::builder()
                    .status(StatusCode::PARTIAL_CONTENT)
                    .header("x-keep", "from serve")
                    .header("x-request-tail", rest.as_ref())
                    .header("connection", "keep-alive")
                    .body(StreamBody::new(stream).boxed_unsync())
                    .unwrap())
            }
        }))
        .await;
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let mut run = Running::start(prepared(&host.endpoint));
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        assert_eq!(
            link.link
                .screen(Request::get("/").body(full("")).unwrap())
                .await
                .unwrap()
                .status(),
            StatusCode::SERVICE_UNAVAILABLE
        );
        assert_eq!(
            link.link
                .screen(Request::connect("serve").body(full("")).unwrap())
                .await
                .unwrap()
                .status(),
            StatusCode::METHOD_NOT_ALLOWED
        );

        serve.ready(server.address);
        assert_eq!(next_serve(&mut status).await, ready());
        let (send_tail, tail) = oneshot::channel();
        let body = stream::iter([Ok(Frame::data(Bytes::from_static(b"first request chunk")))])
            .chain(stream::once(async { Ok(Frame::data(tail.await.unwrap())) }));
        let request = Request::builder()
            .method(Method::PATCH)
            .uri("/screens%2Ftest?keep=a=b")
            .header("authorization", "Bearer test-token")
            .header("cookie", "test=cookie")
            .header("forwarded", "for=192.0.2.1")
            .header("proxy-authorization", "Bearer proxy-token")
            .header("proxy-custom", "probe")
            .header("x-keep", "from host")
            .body(StreamBody::new(body).boxed_unsync())
            .unwrap();
        let mut response = pin!(link.link.screen(request));
        let (captured, first) = tokio::select! {
            captured = requests.recv() => captured.expect("first request fragment"),
            result = &mut response => panic!("response before request tail: {:?}", result.err()),
        };
        assert_eq!(first, "first request chunk");
        assert_eq!(captured.method, Method::PATCH);
        assert_eq!(captured.version, Version::HTTP_11);
        assert_eq!(captured.uri, "/screens%2Ftest?keep=a=b");
        assert_eq!(captured.headers["host"], server.address.to_string());
        assert_eq!(captured.headers["x-keep"], "from host");
        for name in [
            "authorization",
            "cookie",
            "forwarded",
            "proxy-authorization",
            "proxy-custom",
        ] {
            assert_eq!(captured.headers.get(name), None, "{name}");
        }
        send_tail
            .send(Bytes::from_static(b"last request chunk"))
            .unwrap();
        let mut response = response.await.unwrap();
        assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(response.headers()["x-keep"], "from serve");
        assert_eq!(response.headers()["x-request-tail"], "last request chunk");
        assert_eq!(response.headers().get("connection"), None);
        let data = response
            .body_mut()
            .frame()
            .await
            .unwrap()
            .unwrap()
            .into_data()
            .unwrap();
        assert_eq!(data, "first response chunk");
        drop(response);
        response_reset.await.unwrap();

        serve.crash();
        assert_eq!(
            next_serve(&mut status).await,
            ServeState::Stopped {
                retry_in_seconds: 1
            }
        );
        let restart = run.pauses.recv().await.unwrap();
        assert_eq!(restart.duration, Duration::from_secs(1));
        restart.release.send(()).unwrap();
        let new = run.starts.recv().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        let closing = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let closing_address = closing.local_addr().unwrap();
        let _closing = AbortOnDropHandle::new(tokio::spawn(async move {
            loop {
                let _ = closing.accept().await;
            }
        }));
        new.ready(closing_address);
        assert_eq!(next_serve(&mut status).await, ready());
        assert_eq!(
            link.link
                .screen(Request::get("/").body(full("")).unwrap())
                .await
                .unwrap()
                .status(),
            StatusCode::SERVICE_UNAVAILABLE
        );

        run.stop.request();
        new.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);
        assert_eq!(
            run.output
                .lines(false)
                .iter()
                .filter(|line| line.as_str() == "Mokly connect serve: bundled 1.2.3\n")
                .count(),
            2
        );
    })
    .await;
}

fn ready() -> ServeState {
    ServeState::Ready {
        source: ServeSource::Bundled,
        version: CliVersion::new("1.2.3").unwrap(),
    }
}

struct SignalOnDrop(Option<oneshot::Sender<()>>);

impl Drop for SignalOnDrop {
    fn drop(&mut self) {
        if let Some(sender) = self.0.take() {
            let _ = sender.send(());
        }
    }
}

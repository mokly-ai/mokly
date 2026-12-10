//! Check the fixed local origin through the Connect command.

use std::io;
use std::net::SocketAddr;
use std::pin::pin;
use std::sync::Arc;

use async_trait::async_trait;
use bytes::Bytes;
use futures_util::{StreamExt, stream};
use http::{HeaderMap, Method, Request, Response, StatusCode};
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use hyper::body::Incoming;
use hyper::client::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use mokly_cli::connect::origin::{LoopbackOrigin, OriginBinder};
use mokly_link::channel::LinkBody;
use mokly_link::wire::status::ServeState;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, oneshot};
use tokio_util::task::AbortOnDropHandle;

use super::doubles::{Running, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::{Server, full, guarded, listen};
use super::run_tests::next_serve;

#[tokio::test]
async fn connect_fixed_origin_preserves_host_and_streams_to_restarted_serve() {
    guarded(async {
        let (accept, accepted) = oneshot::channel();
        let mut host = TestHost::start(
            vec![ExchangeReply::AcceptAfter(accepted)],
            vec![UpgradeReply::Open],
        )
        .await;
        let (bound, mut addresses) = mpsc::unbounded_channel();
        let mut run =
            Running::start_with_origin(prepared(&host.endpoint), Arc::new(ObserveBind(bound)));
        assert_eq!(host.requests.recv().await.unwrap().method, Method::POST);
        let address = addresses
            .try_recv()
            .expect("the origin binds before the exchange");
        assert_eq!(address.ip().to_string(), "127.0.0.1");
        let socket = TcpStream::connect(address).await.unwrap();
        let (mut sender, driver) = http1::handshake(TokioIo::new(socket)).await.unwrap();
        let _driver = AbortOnDropHandle::new(tokio::spawn(driver));
        assert_eq!(
            request(&mut sender, Method::GET, "/").await,
            (StatusCode::SERVICE_UNAVAILABLE, Bytes::new())
        );
        assert_eq!(
            request(&mut sender, Method::CONNECT, "127.0.0.1:1").await,
            (StatusCode::METHOD_NOT_ALLOWED, Bytes::new())
        );
        accept.send(()).unwrap();

        let (observed, mut incoming) = mpsc::unbounded_channel();
        let first = streaming_serve(observed).await;
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        serve.ready(first.address);
        assert!(matches!(
            next_serve(&mut status).await,
            ServeState::Ready { .. }
        ));

        let (send_tail, tail) = oneshot::channel();
        let body = stream::iter([Ok(Frame::data(Bytes::from_static(b"first ")))])
            .chain(stream::once(async { Ok(Frame::data(tail.await.unwrap())) }));
        let request_body = Request::post("/screens%2Ftest?keep=a=b")
            .header("host", "rebinding.example:1234")
            .header("cookie", "secret")
            .header("authorization", "secret")
            .header("forwarded", "for=192.0.2.1")
            .header("proxy-custom", "secret")
            .header("connection", "keep-alive, X-Hop")
            .header("connection", "X-Other, Host")
            .header("keep-alive", "timeout=3")
            .header("proxy-connection", "keep-alive")
            .header("te", "trailers")
            .header("trailer", "x-trailer")
            .header("upgrade", "websocket")
            .header("x-hop", "remove")
            .header("x-other", "remove")
            .header("x-keep", "retain")
            .header("content-length", "10")
            .body(StreamBody::new(body).boxed_unsync())
            .unwrap();
        let mut response = pin!(sender.send_request(request_body));
        let observed = tokio::select! {
            observed = incoming.recv() => observed.unwrap(),
            result = &mut response => panic!("response before the request tail: {result:?}"),
        };
        assert_eq!(observed.first, "first ");
        assert_eq!(observed.path, "/screens%2Ftest?keep=a=b");
        assert_eq!(observed.headers["host"], "rebinding.example:1234");
        assert_eq!(observed.headers["x-keep"], "retain");
        for name in [
            "cookie",
            "authorization",
            "forwarded",
            "proxy-custom",
            "connection",
            "keep-alive",
            "proxy-connection",
            "te",
            "trailer",
            "transfer-encoding",
            "upgrade",
            "x-hop",
            "x-other",
        ] {
            assert_eq!(observed.headers.get(name), None, "{name}");
        }
        send_tail.send(Bytes::from_static(b"last")).unwrap();
        let mut response = response.await.unwrap();
        let first_chunk = response
            .body_mut()
            .frame()
            .await
            .unwrap()
            .unwrap()
            .into_data()
            .unwrap();
        assert_eq!(first_chunk, "from first serve");
        assert_eq!(response.headers().get("x-reply-hop"), None);
        assert_eq!(response.headers()["x-request-tail"], "last");
        observed.send_response.send(()).unwrap();
        assert_eq!(
            response.into_body().collect().await.unwrap().to_bytes(),
            " response tail"
        );

        serve.crash();
        assert_eq!(
            next_serve(&mut status).await,
            ServeState::Stopped {
                retry_in_seconds: 1
            }
        );
        run.pauses.recv().await.unwrap().release.send(()).unwrap();
        let serve = run.starts.recv().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        let second = listen(service_fn(|_| async {
            Ok(Response::new(full("from second serve")))
        }))
        .await;
        assert_ne!(first.address, second.address);
        serve.ready(second.address);
        assert!(matches!(
            next_serve(&mut status).await,
            ServeState::Ready { .. }
        ));
        assert_eq!(
            request(&mut sender, Method::GET, "/").await,
            (StatusCode::OK, Bytes::from_static(b"from second serve"))
        );
        assert!(addresses.try_recv().is_err(), "the origin bound again");
        run.stop.request();
        serve.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);
    })
    .await;
}

struct ObserveBind(mpsc::UnboundedSender<SocketAddr>);

#[async_trait]
impl OriginBinder for ObserveBind {
    async fn bind(&self) -> io::Result<TcpListener> {
        let listener = LoopbackOrigin.bind().await?;
        self.0.send(listener.local_addr()?).unwrap();
        Ok(listener)
    }
}

struct Observed {
    headers: HeaderMap,
    path: String,
    first: Bytes,
    send_response: oneshot::Sender<()>,
}

async fn streaming_serve(observed: mpsc::UnboundedSender<Observed>) -> Server {
    listen(service_fn(move |request: Request<Incoming>| {
        let observed = observed.clone();
        async move {
            let (parts, mut body) = request.into_parts();
            let first = body.frame().await.unwrap()?.into_data().unwrap();
            let (send_response, wait) = oneshot::channel();
            observed
                .send(Observed {
                    first,
                    headers: parts.headers,
                    path: parts.uri.to_string(),
                    send_response,
                })
                .unwrap_or_else(|_| panic!("observe request"));
            let tail = body.collect().await?.to_bytes();
            let response_body = stream::iter([Ok(Frame::data(Bytes::from_static(
                b"from first serve",
            )))])
            .chain(stream::once(async {
                wait.await.unwrap();
                Ok(Frame::data(Bytes::from_static(b" response tail")))
            }));
            Ok(Response::builder()
                .header("connection", "X-Reply-Hop")
                .header("x-reply-hop", "remove")
                .header("x-request-tail", tail.as_ref())
                .body(StreamBody::new(response_body).boxed_unsync())
                .unwrap())
        }
    }))
    .await
}

async fn request(
    sender: &mut http1::SendRequest<LinkBody>,
    method: Method,
    path: &str,
) -> (StatusCode, Bytes) {
    let response = sender
        .send_request(
            Request::builder()
                .method(method)
                .uri(path)
                .header("host", "localhost:1234")
                .body(full(""))
                .unwrap(),
        )
        .await
        .unwrap();
    (
        response.status(),
        response.into_body().collect().await.unwrap().to_bytes(),
    )
}

"""Check the catalogue event path and the default route in both environments."""

from chart_support import resource


def check_catalogue_stream(documents, environment, catalogue_domain):
    host = "*." + catalogue_domain
    main = resource(documents, "Ingress", "mokly-cloud")
    ingress = main["spec"]
    paths = next(rule for rule in ingress["rules"] if rule["host"] == host)["http"]["paths"]
    ordinary = {"service": {"name": "catalogue", "port": {"name": "http"}}}
    if environment == "preview-pr":
        assert paths == [{"path": "/", "pathType": "Prefix", "backend": ordinary}]
        stream = resource(documents, "Ingress", "mokly-cloud-catalogue-stream")
        assert stream["metadata"]["annotations"] == {
            **main["metadata"]["annotations"],
            "nginx.ingress.kubernetes.io/proxy-read-timeout": "3600",
            "nginx.ingress.kubernetes.io/proxy-send-timeout": "3600",
            "nginx.ingress.kubernetes.io/proxy-buffering": "off",
        }
        assert stream["spec"] == {
            "ingressClassName": ingress["ingressClassName"],
            "tls": ingress["tls"],
            "rules": [{"host": host, "http": {"paths": [{
                "path": "/mokly-viewer/events", "pathType": "Exact", "backend": ordinary,
            }]}}],
        }
    else:
        service = resource(documents, "Service", "catalogue-stream")
        assert service["spec"] == resource(documents, "Service", "catalogue")["spec"]
        assert service["metadata"]["annotations"] == {
            "cloud.google.com/backend-config": '{"default": "catalogue-stream"}',
            "cloud.google.com/neg": '{"ingress": true}',
        }
        normal_backend = resource(documents, "BackendConfig", "catalogue")["spec"]
        assert normal_backend["timeoutSec"] == 30
        stream_backend = resource(documents, "BackendConfig", "catalogue-stream")["spec"]
        assert stream_backend == {**normal_backend, "timeoutSec": 3600}
        assert paths == [
            {"path": "/mokly-viewer/events", "pathType": "Exact", "backend": {
                "service": {"name": "catalogue-stream", "port": {"name": "http"}},
            }},
            {"path": "/*", "pathType": "ImplementationSpecific", "backend": ordinary},
        ]

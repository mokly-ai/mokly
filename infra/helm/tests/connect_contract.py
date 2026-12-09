"""Check the rendered connect listener and the stable public WebSocket route."""

from chart_support import environment, resource
from network_contract import check_connect_network


def check_connect_workload(documents, port, cap):
    api = resource(documents, "Deployment", "api")
    container = api["spec"]["template"]["spec"]["containers"][0]
    assert {"name": "connect", "containerPort": port} in container["ports"]
    env = environment(container)
    assert env["MKC_POD_IP"] == {"valueFrom": {"fieldRef": {"fieldPath": "status.podIP"}}}
    assert env["MKC_CONNECT_INTERNAL_ADDRESS"] == {"value": f"$(MKC_POD_IP):{port}"}
    assert env["MKC_CONNECT_LINKS_PER_PROCESS"] == {"value": str(cap)}
    names = [item["name"] for item in container["env"]]
    assert names.index("MKC_POD_IP") < names.index("MKC_CONNECT_INTERNAL_ADDRESS")
    check_connect_network(documents, port)


def check_stable_connect_route(documents, api_host):
    service = resource(documents, "Service", "api-connect")
    assert service["metadata"]["annotations"] == {
        "cloud.google.com/backend-config": '{"default": "api-connect"}',
        "cloud.google.com/neg": '{"ingress": true}',
    }
    assert service["spec"] == {
        "type": "ClusterIP",
        "selector": {"app.kubernetes.io/name": "api"},
        "ports": [{"name": "http", "port": 80, "targetPort": "http"}],
    }
    backend = resource(documents, "BackendConfig", "api-connect")
    live_backend = resource(documents, "BackendConfig", "api-live")
    assert backend["spec"] == {**live_backend["spec"], "timeoutSec": 3600}
    ingress = resource(documents, "Ingress", "mokly-cloud")
    api = next(rule for rule in ingress["spec"]["rules"] if rule["host"] == api_host)
    assert {
        "path": "/v1/connect/*", "pathType": "ImplementationSpecific",
        "backend": {"service": {"name": "api-connect", "port": {"name": "http"}}},
    } in api["http"]["paths"]


def check_connect_port_rejections(options, environment_name, run):
    failure = run([
        "helm", "template", "mokly-cloud", *options,
        "--set", "api.connectPort=8080",
    ], False)
    assert "api.connectPort must differ from api.port" in failure, failure

    proxy_case = [
        "helm", "template", "mokly-cloud", *options,
        "--set", "api.connectPort=9090",
    ]
    if environment_name == "preview-pr":
        run(proxy_case)
    else:
        failure = run(proxy_case, False)
        assert "api.connectPort must differ from the Cloud SQL proxy port 9090" in failure, failure

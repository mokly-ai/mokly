"""Evaluate the union of rendered policies, including denied cross-namespace paths."""

import ipaddress

from chart_support import resource


NAMESPACE = "mkc-preview-pr-42"
NAME = "app.kubernetes.io/name"
HTTP_WORKLOADS = ("api", "app", "catalogue")
LOAD_BALANCER_ADDRESSES = ("130.211.0.1", "35.191.0.1")


def selected(selector, labels):
    if any(labels.get(key) != value for key, value in selector.get("matchLabels", {}).items()):
        return False
    for expression in selector.get("matchExpressions", []):
        assert expression["operator"] == "In", "add evaluator support before using a new operator"
        if labels.get(expression["key"]) not in expression["values"]:
            return False
    return True


def peer_matches(peer, labels, namespace, address):
    if "ipBlock" in peer:
        if address is None:
            return False
        ip = ipaddress.ip_address(address)
        block = peer["ipBlock"]
        return ip in ipaddress.ip_network(block["cidr"]) and not any(
            ip in ipaddress.ip_network(cidr) for cidr in block.get("except", []))
    if "namespaceSelector" in peer:
        if not selected(peer["namespaceSelector"], {"kubernetes.io/metadata.name": namespace}):
            return False
    elif "podSelector" in peer and namespace != NAMESPACE:
        return False
    return selected(peer.get("podSelector", {}), labels)


def named_ports(documents, workload):
    return {
        (port["name"], port.get("protocol", "TCP")): port["containerPort"]
        for doc in documents
        if doc["kind"] == "Deployment" and doc["metadata"]["name"] == workload
        for container in doc["spec"]["template"]["spec"]["containers"]
        for port in container.get("ports", [])
        if "name" in port
    }


def allows(documents, workload, direction, port, *, peer=None, namespace=NAMESPACE,
           address=None, protocol="TCP", labels=None):
    policies = [doc["spec"] for doc in documents if doc["kind"] == "NetworkPolicy"
                and selected(doc["spec"]["podSelector"], {NAME: workload})
                and direction in doc["spec"]["policyTypes"]]
    if not policies:
        return True
    ingress_ports = named_ports(documents, workload) if direction == "Ingress" else {}
    key = "from" if direction == "Ingress" else "to"
    for policy in policies:
        for rule in policy.get(direction.lower(), []):
            ports = rule.get("ports", [])
            if ports and not any(
                item.get("protocol", "TCP") == protocol
                and ingress_ports.get((item["port"], protocol), item["port"]) == port
                for item in ports
            ):
                continue
            if key not in rule or any(peer_matches(item, labels or {NAME: peer}, namespace, address)
                                      for item in rule[key]):
                return True
    return False


def check_connect_network(documents, port):
    for direction in ("ingress", "egress"):
        policy = resource(documents, "NetworkPolicy", f"api-connect-{direction}")
        assert "helm.sh/hook" not in policy["metadata"].get("annotations", {})
    for target in ("api", "catalogue", "app", "maintenance", "unknown"):
        for source in ("api", "catalogue", "app", "maintenance", "unknown"):
            for namespace in (NAMESPACE, "mkc-preview-pr-43", "default", "mkc-preview-system"):
                expected = target == "api" and source in ("api", "catalogue") and namespace == NAMESPACE
                for workload, direction, peer in ((target, "Ingress", source), (source, "Egress", target)):
                    assert allows(documents, workload, direction, port, peer=peer, namespace=namespace,
                                  address="10.24.1.2") == expected, (target, source, namespace, direction)
    for address in (*LOAD_BALANCER_ADDRESSES, "192.0.2.1"):
        assert not allows(documents, "api", "Ingress", port, address=address)


def check_stable_port_collision(documents):
    for address in LOAD_BALANCER_ADDRESSES:
        assert allows(documents, "app", "Ingress", 8090, address=address), (address, "app", 8090)
        assert allows(documents, "api", "Ingress", 8080, address=address), (address, "api", 8080)
        assert not allows(documents, "api", "Ingress", 8090, address=address), (
            f"load balancer {address} can reach the API connect port when app.port is 8090"
        )


def check_stable_network_without_hooks(documents):
    serving = [doc for doc in documents if "helm.sh/hook" not in doc["metadata"].get("annotations", {})]
    for target in HTTP_WORKLOADS:
        port = named_ports(serving, target)[("http", "TCP")]
        for address in LOAD_BALANCER_ADDRESSES:
            assert allows(serving, target, "Ingress", port, address=address), (
                f"without Helm hooks, load balancer {address} cannot reach {target} on TCP {port}"
            )
    for source in (*HTTP_WORKLOADS, "maintenance"):
        for protocol in ("TCP", "UDP"):
            assert allows(serving, source, "Egress", 53, namespace="kube-system",
                          labels={"k8s-app": "kube-dns"}, protocol=protocol), (source, "kube-dns", protocol)
            assert allows(serving, source, "Egress", 53, address="169.254.20.10",
                          protocol=protocol), (source, "169.254.20.10", protocol)
        for address, port in (("169.254.169.254", 80), ("10.30.0.1", 3307), ("8.8.8.8", 443)):
            assert allows(serving, source, "Egress", port, address=address), (source, address, port)
    check_connect_network(serving, named_ports(serving, "api")[("connect", "TCP")])
    assert resource(serving, "NetworkPolicy", "mokly-cloud-serving")["spec"] == resource(
        documents, "NetworkPolicy", "mokly-cloud")["spec"]


def check_network(documents):
    deny = resource(documents, "NetworkPolicy", "mokly-cloud")["spec"]
    assert deny == {"podSelector": {}, "policyTypes": ["Ingress", "Egress"]}
    for target in ("api", "app", "catalogue"):
        assert allows(documents, target, "Ingress", 8080, peer="controller", namespace="mkc-preview-system")
        assert not allows(documents, target, "Ingress", 9090, peer="controller", namespace="mkc-preview-system")
        for namespace in (NAMESPACE, "mkc-preview-pr-43", "default"):
            for source in ("api", "app", "catalogue", "maintenance", "unknown"):
                expected = namespace == NAMESPACE and target == "api" and source == "catalogue"
                assert allows(documents, target, "Ingress", 8080, peer=source, namespace=namespace) == expected
        assert not allows(documents, target, "Ingress", 8080, address="35.191.0.1")
    for source in ("api", "app", "catalogue", "maintenance", "unknown"):
        expected = source in ("api", "catalogue", "maintenance")
        assert allows(documents, source, "Egress", 5432, peer="postgres") == expected
        assert not allows(documents, source, "Egress", 5432, peer="postgres", namespace="mkc-preview-pr-43")
        assert allows(documents, "postgres", "Ingress", 5432, peer=source) == expected
        assert not allows(documents, "postgres", "Ingress", 5432, peer=source, namespace="mkc-preview-pr-43")
        assert not allows(documents, "postgres", "Ingress", 80, peer=source)
        assert allows(documents, source, "Egress", 8080, peer="api") == (source == "catalogue")
        assert not allows(documents, source, "Egress", 8080, peer="api", namespace="mkc-preview-pr-43")
        assert not allows(documents, source, "Egress", 3307, address="10.30.0.1")
    for name in ("api", "catalogue", "app", "maintenance"):
        for protocol in ("TCP", "UDP"):
            assert allows(documents, name, "Egress", 53, address="169.254.20.10", protocol=protocol)
            assert allows(documents, name, "Egress", 53, namespace="kube-system",
                          labels={"k8s-app": "kube-dns"}, protocol=protocol)
            assert not allows(documents, name, "Egress", 53, namespace="default",
                              labels={"k8s-app": "kube-dns"}, protocol=protocol)
            assert not allows(documents, name, "Egress", 53, namespace="kube-system",
                              labels={"k8s-app": "other"}, protocol=protocol)
        assert allows(documents, name, "Egress", 80, address="169.254.169.254")
        for address in ("8.8.8.8", "2001:4860:4860::8888"):
            assert allows(documents, name, "Egress", 443, address=address)
            assert not allows(documents, name, "Egress", 80, address=address)
        for address in ("10.28.0.1", "10.28.4.151", "172.16.0.1", "192.168.0.1", "169.254.169.254",
                        "169.254.20.10", "127.0.0.1", "100.64.0.1", "fd00::1", "fe80::1"):
            assert not allows(documents, name, "Egress", 443, address=address), (name, address)
    for direction in ("Ingress", "Egress"):
        assert not allows(documents, "unknown", direction, 443, address="8.8.8.8")
    controller = {NAME: "ingress-nginx"}
    for name in ("api", "catalogue", "app", "maintenance", "postgres"):
        assert not allows(documents, name, "Egress", 443, labels=controller, namespace="mkc-preview-system")

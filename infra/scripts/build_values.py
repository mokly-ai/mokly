"""Validate the nonsecret E2B groups, builds and branch sandboxes, before publishing release inputs."""

import ipaddress
import re


# One template build: a bare template ID or a tag can name another build later.
BUILD_REFERENCE = re.compile(r"[A-Za-z0-9]+:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")


def valid_destination(value):
    """Match the runtime's strict IP parser and ipnet's decimal CIDR grammar."""
    destination = value.strip()
    if "%" in destination:
        raise ValueError("IPv6 zones are not IP addresses")
    parts = destination.split("/")
    address_text = parts[0]
    if len(parts) == 2 and "." in address_text:
        head, separator, octets_text = address_text.rpartition(":")
        if not re.fullmatch(r"[0-9]{1,3}(?:[.][0-9]{1,3}){3}", octets_text):
            raise ValueError("CIDR octets require one through three decimal digits")
        octets = [int(octet) for octet in octets_text.split(".")]
        if any(octet > 255 for octet in octets):
            raise ValueError("CIDR octets must fit an IPv4 address")
        address_text = head + separator + ".".join(str(octet) for octet in octets)
    address = ipaddress.ip_address(address_text)
    if len(parts) > 1:
        digits, maximum = (2, 32) if address.version == 4 else (3, 128)
        if (len(parts) != 2 or not re.fullmatch(r"[0-9]{1," + str(digits) + r"}", parts[1])
                or int(parts[1]) > maximum):
            raise ValueError("CIDR requires a bounded decimal prefix length")


def enabled_group(config, name, item, optional, build_reference=False):
    """Validate one all-or-none E2B group of a released template and return whether it is on.

    With `build_reference`, the template must name one build as TEMPLATE_ID:BUILD_ID.
    """
    fields = ["enabled", "template", "deploymentId", *optional]
    if (not isinstance(config, dict) or set(config) - set(fields)
            or type(config.get("enabled")) is not bool):
        raise ValueError(f"{name.capitalize()} config accepts {', '.join(fields[:-1])} and {fields[-1]}")
    if not config["enabled"]:
        if set(config) != {"enabled"}:
            raise ValueError(f"Disabled {name} config contains no {item} settings")
        return False
    if not {"template", "deploymentId"} <= set(config):
        raise ValueError(f"Enabled {name} config requires template and deploymentId")
    label = item.capitalize()
    template = config["template"]
    if not isinstance(template, str) or not template or template.strip() != template:
        raise ValueError(f"{label} template requires a nonempty value without surrounding whitespace")
    if build_reference and not BUILD_REFERENCE.fullmatch(template):
        raise ValueError(f"{label} template requires one build as TEMPLATE_ID:BUILD_ID, "
                         "where BUILD_ID is a lowercase UUID")
    deployment = config["deploymentId"]
    if not isinstance(deployment, str) or not re.fullmatch(r"[a-z0-9-]{1,63}", deployment):
        raise ValueError(f"{label} deploymentId requires 1–63 lowercase letters, digits or hyphens")
    ceiling = config.get("perProcess", 4)
    if type(ceiling) is not int or not 1 <= ceiling <= 16:
        raise ValueError(f"{label} perProcess requires an integer from 1 through 16")
    return True


def branch_sandboxes_config(config):
    if config is None:
        return {"enabled": False}
    enabled_group(config, "branch sandboxes", "branch sandbox", ("perProcess",), build_reference=True)
    return config


def builds_config(config):
    if config is None:
        return {"enabled": False}
    if not enabled_group(config, "builds", "build", ("deniedDestinations", "perProcess")):
        return config
    if "deniedDestinations" in config:
        destinations = config["deniedDestinations"]
        if not isinstance(destinations, list) or len(destinations) > 32:
            raise ValueError("Build deniedDestinations requires at most 32 IPs or CIDRs")
        for value in destinations:
            if not isinstance(value, str):
                raise ValueError("Build deniedDestinations accepts only IPs or CIDRs")
            try:
                valid_destination(value)
            except ValueError as error:
                raise ValueError("Build deniedDestinations accepts only IPs or CIDRs") from error
    return config

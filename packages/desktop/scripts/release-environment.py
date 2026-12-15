"""Resolve desktop build inputs from the deployment domain layout."""

import argparse
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parents[3]


def domain_layout(environment, domain):
    """The API origin and the app origin of one environment.

    The deployment owns the domain layout. The infrastructure tests check that
    these two origins match it for every environment.
    """
    if not re.fullmatch(r"production|main-preview|preview-pr-[1-9][0-9]{0,8}", environment):
        raise ValueError("Invalid environment")
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]*\.[a-z]+", domain):
        raise ValueError("Invalid release domain")
    if environment == "production":
        return "https://api." + domain, "https://" + domain
    label = ("pr-" + environment.removeprefix("preview-pr-")
             if environment.startswith("preview-pr-")
             else "br-" + environment.removesuffix("-preview"))
    return f"https://{label}.preview.api.{domain}", f"https://{label}.preview.{domain}"


def catalogue_domain(environment, base_domain):
    """The catalogue base domain of one environment."""
    if environment == "production":
        return base_domain
    if environment.startswith("preview-pr-"):
        label = "pr-" + environment.removeprefix("preview-pr-")
    else:
        label = "br-" + environment.removesuffix("-preview")
    return f"{label}.preview.{base_domain}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("environment", choices=("production", "main-preview"))
    parser.add_argument("--tag")
    args = parser.parse_args()
    package = json.loads((ROOT / "packages/desktop/package.json").read_text())
    if args.tag is not None:
        version = package["version"]
        if args.tag != "desktop-v" + version:
            parser.error(f"Release tag must equal desktop-v{version}")
    domain = os.environ.get("MKC_DOMAIN", "")
    catalogue_base = os.environ.get("MKC_CATALOGUE_BASE_DOMAIN", "")
    # Fork pull requests receive no repository variables. Reuse the public
    # deployment metadata and the package's existing public homepage instead.
    if args.environment == "main-preview":
        domain = domain or urlsplit(package["homepage"]).hostname
    api, app = domain_layout(args.environment, domain)
    if args.environment == "main-preview" and not catalogue_base:
        with urlopen(app + "/_config", timeout=30) as response:
            catalogue_base = json.load(response)["catalogueBaseDomain"]
    catalogue = catalogue_domain(args.environment, catalogue_base)
    print(f"EXPO_PUBLIC_MKC_API_ORIGIN={api}")
    print(f"EXPO_PUBLIC_MKC_APP_ORIGIN={app}")
    print(f"MKC_CATALOGUE_BASE_DOMAIN={catalogue}")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Complete one turn and record the settings given to the agent."""

import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys


def send(kind, **fields):
    print(json.dumps({"type": kind, "session_id": "fixture-session", **fields}), flush=True)


def fetch_tools(server):
    """Keep stdin open until the asynchronous tools/list reply arrives."""
    with subprocess.Popen(
        [server["command"], *server["args"]],
        env={**os.environ, **server["env"]},
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    ) as child:
        requests = [
            {
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2025-11-25",
                    "capabilities": {},
                    "clientInfo": {"name": "fixture", "version": "1"},
                },
            },
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
        ]
        try:
            child.stdin.writelines(json.dumps(request) + "\n" for request in requests)
            child.stdin.flush()
            replies = [child.stdout.readline() for _ in range(2)]
        except BrokenPipeError:
            replies = []
        child.stdin.close()
        status = child.wait(timeout=10)
        return {"status": status, "replies": replies, "stderr": child.stderr.read()}


def fill_git_credential():
    settings = [
        [os.environ[f"GIT_CONFIG_KEY_{index}"], os.environ[f"GIT_CONFIG_VALUE_{index}"]]
        for index in range(int(os.environ.get("GIT_CONFIG_COUNT", "0")))
    ]
    result = subprocess.run(
        ["git", "credential", "fill"],
        input="protocol=https\nhost=github.com\n\n",
        env={**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_ASKPASS": "/bin/false"},
        capture_output=True,
        text=True,
        timeout=10,
        check=False,
    )
    return {"settings": settings, "status": result.returncode, "output": result.stdout}


def run_gh():
    """Run gh by name with two arguments, as an agent does."""
    result = subprocess.run(
        ["gh", "first argument", "it's \"second\""],
        capture_output=True,
        text=True,
        timeout=10,
        check=False,
    )
    return {"status": result.returncode, "output": result.stdout, "stderr": result.stderr}


if sys.argv[1:] == ["--version"]:
    print("@CLAUDE_VERSION@ (Claude Code)")
    sys.exit(0)

monitor_port = @MONITOR_PORT@
if monitor_port is not None:
    signal.signal(signal.SIGTERM, signal.SIG_IGN)

initialize = json.loads(sys.stdin.readline())
send(
    "control_response",
    response={"request_id": initialize["request_id"], "subtype": "success", "response": {}},
)
prompt = json.loads(sys.stdin.readline())
send("system", subtype="init")

config = Path(sys.argv[sys.argv.index("--mcp-config") + 1])
servers = json.loads(config.read_text())["mcpServers"]
helper = servers["agent-runner"]
record = {
    "environment": sorted(os.environ),
    "pid": os.getpid(),
    "prompt": prompt["message"]["content"],
    "search_paths": {key: os.environ.get(key) for key in ("PATH", "LD_LIBRARY_PATH")},
    "mokly": servers.get("mokly"),
    "mcp_helper": {"command": helper["command"], "args": helper["args"]},
}
if @EXERCISE_HELPERS@:
    record["tools"] = fetch_tools(helper)
    record["git"] = fill_git_credential()
    record["gh"] = run_gh()
Path(".claude-launch.json").write_text(json.dumps(record))

if not @HOLD_TURN@:
    send("result", subtype="success", user_message_uuid=prompt["uuid"])

if monitor_port is None:
    sys.stdin.read()
else:
    # The socket stays open until the runner kills the stub or the test releases it.
    with socket.create_connection(("127.0.0.1", monitor_port)) as monitor:
        sys.stdin.read()
        monitor.recv(1)

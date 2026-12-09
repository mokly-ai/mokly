"""The operator flag and the operator reads through the real API and Postgres."""

from datetime import datetime, timezone
import sys
import uuid

from smoke_support import Api


def utc_day():
    """The current UTC day, as the API writes a last-active date."""
    return datetime.now(timezone.utc).date().isoformat()


def operators(executable):
    operator_email = "operator-" + str(uuid.uuid4()) + "@example.com"
    listed = " " + operator_email.upper() + " ,other-operator-" + str(uuid.uuid4()) + "@example.com"
    api = Api(executable, overrides={"MKC_OPERATOR_EMAILS": listed})
    try:
        first_day = utc_day()
        operator = api.signup(operator_email)
        member = api.signup()
        for session, expected in ((operator, True), (member, False)):
            read, _ = api.call("GET", "/v1/session", session=session)
            assert read["user"]["email"] == session["email"], read
            assert read["operator"] is expected, read
        print("PASS operator session: the listed account reads operator true, another account false")
        operator_reads(api, operator, member, first_day)
    finally:
        api.close()


def operator_reads(api, operator, member, first_day):
    slug = "w-" + uuid.uuid4().hex[:12]
    workspace, _ = api.call("POST", "/v1/workspaces", {"name": "Operator Smoke", "slug": slug},
                            session=member, expected=201)
    member_id = member["user"]["id"]
    search = member["email"].split("@")[0].upper()
    reads = [
        ("GetOperatorOverview", "/v1/operator/overview", {}),
        ("ListOperatorUsers", "/v1/operator/users?limit=1&search=" + search, {}),
        ("GetOperatorUser", "/v1/operator/users/" + member_id, {"target_user": member_id}),
        ("ListOperatorWorkspaces", "/v1/operator/workspaces?search=" + slug.upper(), {}),
        ("GetOperatorWorkspace", "/v1/operator/workspaces/" + workspace["id"],
         {"target_workspace": workspace["id"]}),
    ]
    answers = []
    for operation, path, targets in reads:
        for session in (None, member):
            error, _ = api.call("GET", path, session=session, expected=404)
            assert error["error"]["reason"] == "not-found", (path, error)
        answer, _ = api.call("GET", path, session=operator)
        answers.append(answer)
        line = api.event("operation", operation)
        assert line == dict({"message": "operator read", "operator": operator["user"]["id"],
                             "operation": operation}, **targets), line
    overview, users, user, workspaces, detail = answers
    signed_in = {first_day, utc_day()}
    assert [row["id"] for row in users["items"]] == [member_id], users
    assert users["nextCursor"] is None and users["items"][0]["lastActiveOn"] in signed_in, users
    assert user["lastActiveOn"] in signed_in and user["activeSessions"] == 1, user
    assert overview == {
        "people": {"users": 2, "signUps7Days": 2, "signUps30Days": 2,
                   "active30Days": 2, "active90Days": 2},
        "workspaces": {"plans": [{"plan": "free", "workspaces": 1},
                                 {"plan": "team", "workspaces": 0}],
                       "projects": 0, "publications": 0},
        "builds": {"published": 0, "failed": 0, "timedOut": 0, "cancelled": 0, "superseded": 0},
        "billing": {"subscriptions": 0, "editorSeats": 0, "collaboratorSeats": 0,
                    "storedBytes": 0},
        "history": [],
    }, overview
    assert [row["workspace"]["id"] for row in user["workspaces"]] == [workspace["id"]], user
    assert [row["id"] for row in workspaces["items"]] == [workspace["id"]], workspaces
    assert [row["userId"] for row in detail["members"]] == [member_id], detail
    assert (detail["builds"], detail["publications"]) == ([], []), detail
    unknown = str(uuid.uuid4())
    for path in ("/v1/operator/users/" + unknown, "/v1/operator/workspaces/" + unknown):
        error, _ = api.call("GET", path, session=operator, expected=404)
        assert error["error"]["reason"] == "not-found", (path, error)
    for line in api.lines:
        if "operator read" in line:
            for secret in (operator["email"], member["email"], search):
                assert secret.lower() not in line.lower(), line
    print("PASS operator reads: only the operator reads the overview, users and workspaces, "
          "and each read logs IDs only")


if __name__ == "__main__":
    operators(sys.argv[1])

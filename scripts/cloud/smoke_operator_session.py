"""The session read's operator flag through the real API and Postgres."""

import sys
import uuid

from smoke_support import Api


def operator_session(executable):
    operator_email = "operator-" + str(uuid.uuid4()) + "@example.com"
    listed = " " + operator_email.upper() + " ,other-operator-" + str(uuid.uuid4()) + "@example.com"
    api = Api(executable, overrides={"MKC_OPERATOR_EMAILS": listed})
    try:
        operator = api.signup(operator_email)
        member = api.signup()
        for session, expected in ((operator, True), (member, False)):
            read, _ = api.call("GET", "/v1/session", session=session)
            assert read["user"]["email"] == session["email"], read
            assert read["operator"] is expected, read
        print("PASS operator session: the listed account reads operator true, another account false")
    finally:
        api.close()


if __name__ == "__main__":
    operator_session(sys.argv[1])

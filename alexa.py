"""Alexa skill: reads out the outfit the app saved for a day.

Only requests signed by Amazon, for the skill named in ALEXA_SKILL_ID, get an answer.
"""
import base64
import os
import posixpath
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

CERTS = {}  # signing certificates already checked, by address


class Refused(Exception):
    pass


def skill_id():
    return os.environ.get("ALEXA_SKILL_ID", "").strip()


def trusted_roots():
    import certifi
    from cryptography import x509
    with open(certifi.where(), "rb") as f:
        return x509.load_pem_x509_certificates(f.read())


def fetch(url):
    class Stay(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a):
            return None
    with urllib.request.build_opener(Stay).open(url, timeout=4) as r:
        return r.read(100_000)


def signing_cert(url):
    from cryptography import x509
    from cryptography.x509.verification import PolicyBuilder, Store
    u = urlsplit(url or "")
    path = posixpath.normpath(re.sub("/+", "/", u.path))
    if u.scheme.lower() != "https" or (u.hostname or "") != "s3.amazonaws.com" or u.port not in (None, 443) \
            or u.username or not path.startswith("/echo.api/") or "%" in path:
        raise Refused("certificate address")
    now = datetime.now(timezone.utc)
    cert = CERTS.get(path)
    if cert is None or cert.not_valid_after_utc < now:
        chain = x509.load_pem_x509_certificates(fetch("https://s3.amazonaws.com" + path))
        # Checks the dates, the name and the chain up to a public root.
        PolicyBuilder().store(Store(trusted_roots())).time(now).build_server_verifier(
            x509.DNSName("echo-api.amazon.com")).verify(chain[0], chain[1:])
        CERTS.clear()
        cert = CERTS[path] = chain[0]
    return cert


def check(raw, headers, body):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding
    try:
        cert = signing_cert(headers.get("SignatureCertChainUrl"))
        cert.public_key().verify(base64.b64decode(headers.get("Signature-256") or "", validate=True), raw,
                                 padding.PKCS1v15(), hashes.SHA256())
        sent = datetime.fromisoformat(body["request"]["timestamp"].replace("Z", "+00:00"))
        if abs((datetime.now(timezone.utc) - sent).total_seconds()) > 150:
            raise Refused("old request")
        system = body.get("context", {}).get("System", {}).get("application") or body.get("session", {}).get("application")
        if not skill_id() or system["applicationId"] != skill_id():
            raise Refused("another skill")
    except Refused:
        raise
    except Exception as e:  # any doubt is a refusal
        raise Refused(type(e).__name__) from e


def say(text, end=True, session=None):
    speech = {"type": "PlainText", "text": text[:6000]}
    out = {"outputSpeech": speech, "shouldEndSession": end}
    if not end:
        out["reprompt"] = {"outputSpeech": {"type": "PlainText", "text": "You can ask why, or ask about tomorrow."}}
    return {"version": "1.0", "sessionAttributes": session or {}, "response": out}


def answer(body, plan):
    req = body["request"]
    if req["type"] == "SessionEndedRequest":
        return {"version": "1.0", "response": {}}
    intent = req.get("intent", {}) if req["type"] == "IntentRequest" else {"name": "OutfitIntent"}
    name = intent.get("name")
    if name in ("AMAZON.StopIntent", "AMAZON.CancelIntent", "AMAZON.NavigateHomeIntent"):
        return say("Have a good day.")
    if name not in ("OutfitIntent", "WhyIntent"):
        return say("Ask me what to wear today or tomorrow, or ask why.", False)
    try:
        now = datetime.now(ZoneInfo((plan or {}).get("zone") or "UTC"))
    except Exception:
        now = datetime.now(timezone.utc)
    today = now.date()
    asked = (intent.get("slots") or {}).get("day", {}).get("value") or ""
    if name == "WhyIntent":
        asked = asked or (body.get("session", {}).get("attributes") or {}).get("day") or ""
    if asked and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", asked):
        return say("I can answer for a single day, like today or Friday.", False)
    day = asked or today.isoformat()
    look = next((d for d in (plan or {}).get("days", []) if d.get("date") == day), None)
    if not look:
        return say("I have no outfit saved for that day. Open Skyrobe on your phone or computer once, "
                   "and it will plan the coming week.")
    when = "today" if day == today.isoformat() else "tomorrow" if day == (today + timedelta(1)).isoformat() \
        else "on " + datetime.fromisoformat(day).strftime("%A")
    if name == "WhyIntent":
        return say(look["why"], True)
    old = (today - datetime.fromisoformat(plan["saved"][:10]).date()).days
    note = f" This uses the forecast from {old} days ago." if old > 1 else ""
    return say(f"For {when}, {look['wear']}{note} Would you like to know why?", False, {"day": day})

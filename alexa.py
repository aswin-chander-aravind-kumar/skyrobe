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

# What someone says they are doing, and the kind of outfit it needs. The first match wins.
PLANS = (
    ("active", r"gym|\b(?:a|for a|go(?:ing)?) run|\brunning(?! errands)|\bhik|sport|training|walk the dog|cycl|work(?:ing)? ?out|exercis|tennis|golf"),
    ("special", r"wedding|party|gala|anniversary|ceremony|birthday|graduation|special|black tie|formal|engagement"),
    ("everyday", r"lunch|brunch|breakfast|coffee|errand|shopping|casual|relax|travel|airport|weekend|every ?day|movie"),
    ("work", r"\bwork|office|\bmeeting(?! (?:my |some |with )?(?:friend|people))|client|interview|business|conference|presentation"),
    ("evening", r"friend|dinner|date|theat|drinks|evening|club|out\b|\bbar\b|restaurant|concert"),
)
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


def occasion(text):
    return next((k for k, words in PLANS if re.search(words, text, re.I)), None)


def answer(body, plan):
    req = body["request"]
    if req["type"] == "SessionEndedRequest":
        return {"version": "1.0", "response": {}}
    intent = req.get("intent", {}) if req["type"] == "IntentRequest" else {"name": "OutfitIntent"}
    name = intent.get("name")
    if name in ("AMAZON.StopIntent", "AMAZON.CancelIntent", "AMAZON.NavigateHomeIntent"):
        return say("Have a good day.")
    if name not in ("OutfitIntent", "PlanIntent", "WhyIntent"):
        return say("Ask me what to wear today or tomorrow, or tell me your plans, like: I'm going out with friends.", False)
    try:
        now = datetime.now(ZoneInfo((plan or {}).get("zone") or "UTC"))
    except Exception:
        now = datetime.now(timezone.utc)
    today = now.date()
    slots, before = intent.get("slots") or {}, body.get("session", {}).get("attributes") or {}
    asked = slots.get("day", {}).get("value") or ""
    said = re.sub(r"[^\w' -]", "", slots.get("plan", {}).get("value") or "")[:80].strip()
    kind = occasion(said)
    if name == "PlanIntent" and not kind:
        return say("What are your plans? You can say dinner, work, a party, the gym or going out with friends.", False)
    if name == "WhyIntent":
        asked, kind = asked or before.get("day") or "", before.get("plan")
    if asked and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", asked):
        return say("I can answer for a single day, like today or Friday.", False)
    day = asked or today.isoformat()
    look = next((d for d in (plan or {}).get("days", []) if d.get("date") == day), None)
    if not look:
        return say("I have no outfit saved for that day. Open Skyrobe on your phone or computer once, "
                   "and it will plan the coming week.")
    if kind:
        look = (look.get("plans") or {}).get(kind)
        if not look:
            return say("I have no outfit saved for that yet. Open Skyrobe on your phone or computer once, then ask me again.")
    when = "today" if day == today.isoformat() else "tomorrow" if day == (today + timedelta(1)).isoformat() \
        else "on " + datetime.fromisoformat(day).strftime("%A")
    if name == "WhyIntent":
        return say(look["why"], True)
    old = (today - datetime.fromisoformat(plan["saved"][:10]).date()).days
    note = f" This uses the forecast from {old} days ago." if old > 1 else ""
    names = {"everyday": "a casual plan", "work": "work", "evening": "an evening out", "special": "a special occasion", "active": "something active"}
    lead = f"For {names[kind]} {when}" if kind else f"For {when}"
    return say(f"{lead}, {look['wear']}{note} Would you like to know why?", False, {"day": day, **({"plan": kind} if kind else {})})

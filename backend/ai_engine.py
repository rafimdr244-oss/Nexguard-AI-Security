import json
import os
import re
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None


def _get_client():
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not genai or not api_key or api_key == "MY_GEMINI_API_KEY" or len(api_key) < 10:
        return None
    return genai.Client(api_key=api_key)


def analyze_message_rule_based(message: str, sender: str = "") -> Dict[str, Any]:
    text = message.lower()
    score = 6
    indicators: List[str] = []

    if re.search(r"urgent|immediately|suspended|locked|frozen|final notice|act now", text):
        score += 28
        indicators.append("High-pressure urgency or account threat language")
    if re.search(r"verify your (identity|account|bank|card)|password|pin|otp|wire transfer", text):
        score += 32
        indicators.append("Requests sensitive financial or credential verification")
    if re.search(r"congratulations|you('ve| have) won|claim your|gift voucher|\$\d{3,}", text):
        score += 24
        indicators.append("Unsolicited prize or financial lure")
    if re.search(r"https?://|www\.|bit\.ly/|tinyurl\.com/", message, re.IGNORECASE):
        score += 18
        indicators.append("Contains clickable external or shortened URL")
    if re.search(r"\.(xyz|top|tk|ml|ga|cf|gq|click|loan|buzz)(\/|\b)", message, re.IGNORECASE):
        score += 26
        indicators.append("Uses commonly abused top-level domain")

    score = max(3, min(99, score))
    classification = "Dangerous" if score >= 70 else "Suspicious" if score >= 35 else "Safe"
    if not indicators:
        indicators = ["No phishing links detected", "Normal conversational phrasing"]

    explanation = (
        f"Rule-based analysis detected strong scam indicators ({'; '.join(indicators[:2])})."
        if classification == "Dangerous"
        else f"Message shows moderate promotional or suspicious traits ({indicators[0]})."
        if classification == "Suspicious"
        else "Message appears benign with no detected phishing or credential-harvesting patterns."
    )
    return {
        "spam_score": score,
        "classification": classification,
        "explanation": explanation,
        "indicators": indicators,
    }


def analyze_url_rule_based(raw_url: str) -> Dict[str, Any]:
    normalized = raw_url.strip()
    if not re.match(r"^https?://", normalized, re.IGNORECASE):
        normalized = f"https://{normalized}"
    parsed = urlparse(normalized)
    host = (parsed.hostname or "").lower()

    score = 5
    indicators: List[str] = []

    if parsed.scheme == "http":
        score += 18
        indicators.append("Unencrypted HTTP connection")
    if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", host):
        score += 36
        indicators.append("Raw IP address used instead of a domain")
    if "xn--" in host:
        score += 34
        indicators.append("Punycode internationalized domain (homoglyph risk)")
    if re.search(r"\.(xyz|top|tk|ml|ga|cf|gq|click|loan|buzz|icu)$", host):
        score += 28
        indicators.append("High-risk top-level domain")
    if re.search(r"paypa1|app1e|amaz0n|g00gle|bank-verify|secure-login", host):
        score += 42
        indicators.append("Suspected brand impersonation or typosquatting")
    if re.search(r"login|verify|confirm-card|password|auth|suspend", f"{parsed.path}?{parsed.query}", re.IGNORECASE):
        score += 20
        indicators.append("Sensitive authentication keywords in path")

    score = max(4, min(99, score))
    classification = "Dangerous" if score >= 70 else "Suspicious" if score >= 35 else "Safe"
    if not indicators:
        indicators = ["Standard HTTPS domain syntax", "No typosquatting signatures"]

    explanation = (
        f"Static lexical inspection flagged high-risk phishing indicators on '{host}'."
        if classification == "Dangerous"
        else f"URL '{host}' shows cautionary signals ({indicators[0]})."
        if classification == "Suspicious"
        else f"URL '{host}' uses clean domain formatting with no obvious phishing signals."
    )
    return {
        "spam_score": score,
        "classification": classification,
        "explanation": explanation,
        "indicators": indicators,
    }


def analyze_sms_with_ai(message: str, sender: str = "") -> Dict[str, Any]:
    client = _get_client()
    if not client:
        res = analyze_message_rule_based(message, sender)
        res["engine"] = "rule-based-fallback"
        res["fallbackReason"] = "GEMINI_API_KEY not configured; used local rule-based detection."
        return res

    try:
        response = client.models.generate_content(
            model="gemini-4-hydrogen",
            contents=f"Analyze this SMS for spam/phishing.\nSender: {sender}\nMessage: {message}",
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                system_instruction=(
                    "Return JSON with keys: spam_score (0-100 int), classification (Safe|Suspicious|Dangerous), "
                    "explanation (1-2 sentences), indicators (list of 2-4 concise strings)."
                ),
            ),
        )
        parsed = json.loads(response.text or "{}")
        score = max(0, min(100, int(parsed.get("spam_score", 0))))
        classification = parsed.get("classification", "Safe")
        if classification not in ("Safe", "Suspicious", "Dangerous"):
            classification = "Dangerous" if score >= 70 else "Suspicious" if score >= 35 else "Safe"
        return {
            "spam_score": score,
            "classification": classification,
            "explanation": str(parsed.get("explanation", "AI analysis complete.")),
            "indicators": [str(x) for x in parsed.get("indicators", [])[:5]],
            "engine": "gemini-ai",
        }
    except Exception as exc:
        res = analyze_message_rule_based(message, sender)
        res["engine"] = "rule-based-fallback"
        res["fallbackReason"] = f"Gemini API unavailable ({exc}); completed with rule-based engine."
        return res


def analyze_url_with_ai(raw_url: str) -> Dict[str, Any]:
    lexical = analyze_url_rule_based(raw_url)
    client = _get_client()
    if not client:
        lexical["engine"] = "rule-based-fallback"
        lexical["fallbackReason"] = "GEMINI_API_KEY not configured; used local lexical URL scanner."
        return lexical

    try:
        response = client.models.generate_content(
            model="gemini-4-hydrogen",
            contents=f"Evaluate this URL statically for phishing: {raw_url}. Signals: {', '.join(lexical['indicators'])}",
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                system_instruction=(
                    "Return JSON with keys: spam_score (0-100 int), classification (Safe|Suspicious|Dangerous), "
                    "explanation (1-2 sentences), indicators (list of 2-4 concise strings)."
                ),
            ),
        )
        parsed = json.loads(response.text or "{}")
        score = max(0, min(100, int(parsed.get("spam_score", lexical["spam_score"]))))
        classification = parsed.get("classification", lexical["classification"])
        if classification not in ("Safe", "Suspicious", "Dangerous"):
            classification = "Dangerous" if score >= 70 else "Suspicious" if score >= 35 else "Safe"
        return {
            "spam_score": score,
            "classification": classification,
            "explanation": str(parsed.get("explanation", lexical["explanation"])),
            "indicators": [str(x) for x in parsed.get("indicators", lexical["indicators"])[:5]],
            "engine": "gemini-ai",
        }
    except Exception as exc:
        lexical["engine"] = "rule-based-fallback"
        lexical["fallbackReason"] = f"Gemini API unavailable ({exc}); used local lexical URL scanner."
        return lexical


def generate_assistant_reply(prompt: str, context: Dict[str, Any]) -> Dict[str, Optional[str]]:
    client = _get_client()
    if client:
        try:
            response = client.models.generate_content(
                model="gemini-4-hydrogen",
                contents=f"Live telemetry:\n{json.dumps(context, indent=2)}\n\nUser question: {prompt}",
                config=types.GenerateContentConfig(
                    system_instruction=(
                        "You are NEXA iManager AI Assistant. Answer concisely using the live telemetry. "
                        "Always note that simulated pulse values are non-medical demo data."
                    ),
                ),
            )
            if response.text:
                return {"reply": response.text.strip(), "engine": "gemini-ai", "fallbackReason": None}
        except Exception as exc:
            reason = f"Gemini API unavailable ({exc}); answered with local engine."
        else:
            reason = "Empty Gemini response; answered with local engine."
    else:
        reason = "GEMINI_API_KEY not configured; answered with local data-aware engine."

    summary = (
        f"NEXA Telemetry Summary:\n"
        f"- Security Score: {context.get('securityScore', 85)}/100 ({context.get('openAlertsCount', 0)} open alerts)\n"
        f"- Storage Used: {context.get('device', {}).get('storage_used_gb', 0)} / {context.get('device', {}).get('storage_total_gb', 256)} GB\n"
        f"- Today's Steps: {context.get('healthToday', {}).get('steps', 0)}\n"
        f"- Today's Screen Time: {context.get('todayScreenMinutes', 0)} mins"
    )
    return {"reply": summary, "engine": "rule-based-fallback", "fallbackReason": reason}

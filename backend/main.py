import json
from datetime import datetime, timezone
from typing import Dict, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ai_engine import analyze_sms_with_ai, analyze_url_with_ai, generate_assistant_reply
from database import get_connection, init_db

load_dotenv()
init_db()

app = FastAPI(
    title="NEXA iManager AI API",
    version="1.0.0",
    description="REST API for NEXA iManager AI — Spam Shield, Health Monitoring, Device Performance, Security, Wellbeing, Automation, and Privacy.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)


class ScanMessageRequest(BaseModel):
    sender: str = Field(default="Manual Input", max_length=80)
    message: str = Field(..., min_length=1, max_length=4000)


class ScanUrlRequest(BaseModel):
    url: str = Field(..., min_length=3, max_length=1000)


class HealthActivityRequest(BaseModel):
    steps: int = Field(..., ge=0, le=150000)
    activity_type: str = Field(default="Walking & Running", max_length=80)
    source: str = Field(default="Manual / Motion Entry", max_length=60)
    activity_date: Optional[str] = None


class HeartRateRequest(BaseModel):
    bpm: int = Field(..., ge=35, le=220)
    source: str = Field(default="Simulated Demo (Non-Medical)", max_length=80)


class AlertStatusRequest(BaseModel):
    status: str = Field(..., pattern="^(open|resolved)$")


class PermissionUpdateRequest(BaseModel):
    background_access: Optional[bool] = None
    tracking_blocked: Optional[bool] = None


class ScreenTimeRequest(BaseModel):
    app_name: str = Field(..., min_length=1, max_length=60)
    category: str = Field(default="Productivity", max_length=40)
    minutes: int = Field(..., ge=1, le=720)


class AutomationRuleRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    category: str = Field(default="Custom", max_length=40)
    trigger_condition: str = Field(..., min_length=1, max_length=160)
    action_summary: str = Field(..., min_length=1, max_length=200)


class SettingsUpdateRequest(BaseModel):
    settings: Optional[Dict[str, str]] = None


class AssistantChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2500)


def _rows_to_dicts(rows):
    return [dict(r) for r in rows]


@app.get("/api/device")
def get_device():
    conn = get_connection()
    try:
        device = dict(conn.execute("SELECT * FROM device_info WHERE id = 1").fetchone())
        files = _rows_to_dicts(conn.execute("SELECT * FROM storage_files ORDER BY size_mb DESC").fetchall())
        return {"device": device, "files": files}
    finally:
        conn.close()


@app.post("/api/device/optimize")
def optimize_device():
    conn = get_connection()
    try:
        current = dict(conn.execute("SELECT * FROM device_info WHERE id = 1").fetchone())
        new_ram = max(2.6, round(current["ram_used_gb"] - 1.4, 1))
        new_score = min(98, max(current["performance_score"], 94))
        conn.execute(
            "UPDATE device_info SET ram_used_gb = ?, performance_score = ?, last_optimized_at = datetime('now') WHERE id = 1",
            (new_ram, new_score),
        )
        conn.commit()
        return {"device": dict(conn.execute("SELECT * FROM device_info WHERE id = 1").fetchone())}
    finally:
        conn.close()


@app.delete("/api/device/files/{file_id}")
def delete_storage_file(file_id: int):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM storage_files WHERE id = ?", (file_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="File not found")
        conn.execute("DELETE FROM storage_files WHERE id = ?", (file_id,))
        conn.commit()
        return {"deleted": True, "id": file_id}
    finally:
        conn.close()


@app.get("/api/spam/history")
def get_spam_history():
    conn = get_connection()
    try:
        rows = _rows_to_dicts(conn.execute("SELECT * FROM spam_scans ORDER BY created_at DESC LIMIT 50").fetchall())
        for r in rows:
            r["indicators"] = json.loads(r.get("indicators_json") or "[]")
        return {"items": rows}
    finally:
        conn.close()


@app.post("/api/spam/scan-message", status_code=201)
def scan_message(payload: ScanMessageRequest):
    analysis = analyze_sms_with_ai(payload.message, payload.sender)
    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO spam_scans (scan_type, sender_or_source, content, spam_score, classification, explanation, indicators_json, engine)
            VALUES ('sms', ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.sender,
                payload.message,
                analysis["spam_score"],
                analysis["classification"],
                analysis["explanation"],
                json.dumps(analysis["indicators"]),
                analysis["engine"],
            ),
        )
        conn.commit()
        saved = dict(conn.execute("SELECT * FROM spam_scans WHERE id = ?", (cur.lastrowid,)).fetchone())
        saved["indicators"] = analysis["indicators"]
        return {"item": saved, "fallbackReason": analysis.get("fallbackReason")}
    finally:
        conn.close()


@app.post("/api/spam/scan-url", status_code=201)
def scan_url(payload: ScanUrlRequest):
    analysis = analyze_url_with_ai(payload.url)
    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO spam_scans (scan_type, sender_or_source, content, spam_score, classification, explanation, indicators_json, engine)
            VALUES ('url', 'URL Scanner', ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.url,
                analysis["spam_score"],
                analysis["classification"],
                analysis["explanation"],
                json.dumps(analysis["indicators"]),
                analysis["engine"],
            ),
        )
        conn.commit()
        saved = dict(conn.execute("SELECT * FROM spam_scans WHERE id = ?", (cur.lastrowid,)).fetchone())
        saved["indicators"] = analysis["indicators"]
        return {"item": saved, "fallbackReason": analysis.get("fallbackReason")}
    finally:
        conn.close()


@app.delete("/api/spam/history/{scan_id}")
def delete_spam_scan(scan_id: int):
    conn = get_connection()
    try:
        conn.execute("DELETE FROM spam_scans WHERE id = ?", (scan_id,))
        conn.commit()
        return {"deleted": True, "id": scan_id}
    finally:
        conn.close()


@app.get("/api/health/activities")
def get_health_activities():
    conn = get_connection()
    try:
        activities = _rows_to_dicts(conn.execute("SELECT * FROM health_activities ORDER BY activity_date DESC LIMIT 30").fetchall())
        heart_rates = _rows_to_dicts(conn.execute("SELECT * FROM heart_rate_records ORDER BY measured_at DESC LIMIT 20").fetchall())
        return {"activities": activities, "heartRates": heart_rates, "goals": {"dailySteps": 10000, "dailyCalories": 550}}
    finally:
        conn.close()


@app.post("/api/health/activities", status_code=201)
def add_health_activity(payload: HealthActivityRequest):
    date_str = payload.activity_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    dist = round(payload.steps * 0.00076, 2)
    cals = round(payload.steps * 0.044 + 80)
    mins = max(1, round(payload.steps / 115))
    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO health_activities (activity_date, steps, distance_km, calories_kcal, active_minutes, activity_type, source)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (date_str, payload.steps, dist, cals, mins, payload.activity_type, payload.source),
        )
        conn.commit()
        return {"item": dict(conn.execute("SELECT * FROM health_activities WHERE id = ?", (cur.lastrowid,)).fetchone())}
    finally:
        conn.close()


@app.post("/api/health/heart-rate", status_code=201)
def add_heart_rate(payload: HeartRateRequest):
    zone = "Resting" if payload.bpm < 60 else "Normal Resting" if payload.bpm <= 85 else "Light Cardio" if payload.bpm <= 115 else "Elevated"
    conn = get_connection()
    try:
        cur = conn.execute(
            "INSERT INTO heart_rate_records (bpm, zone, source) VALUES (?, ?, ?)",
            (payload.bpm, zone, payload.source),
        )
        conn.commit()
        return {"item": dict(conn.execute("SELECT * FROM heart_rate_records WHERE id = ?", (cur.lastrowid,)).fetchone())}
    finally:
        conn.close()


@app.get("/api/security/overview")
def get_security_overview():
    conn = get_connection()
    try:
        alerts = _rows_to_dicts(conn.execute("SELECT * FROM security_alerts ORDER BY created_at DESC").fetchall())
        open_alerts = [a for a in alerts if a["status"] == "open"]
        score = max(35, min(100, 98 - len(open_alerts) * 8))
        return {"score": score, "status": "Protected" if score >= 85 else "Attention Advised", "alerts": alerts, "openAlertsCount": len(open_alerts)}
    finally:
        conn.close()


@app.put("/api/security/alerts/{alert_id}")
def update_security_alert(alert_id: int, payload: AlertStatusRequest):
    conn = get_connection()
    try:
        conn.execute("UPDATE security_alerts SET status = ? WHERE id = ?", (payload.status, alert_id))
        conn.commit()
        return get_security_overview()
    finally:
        conn.close()


@app.get("/api/privacy/permissions")
def get_privacy_permissions():
    conn = get_connection()
    try:
        rows = _rows_to_dicts(conn.execute("SELECT * FROM app_permissions").fetchall())
        for r in rows:
            r["permissions"] = json.loads(r.get("permissions_json") or "[]")
            r["background_access"] = bool(r["background_access"])
            r["tracking_blocked"] = bool(r["tracking_blocked"])
        return {"items": rows}
    finally:
        conn.close()


@app.put("/api/privacy/permissions/{perm_id}")
def update_privacy_permission(perm_id: int, payload: PermissionUpdateRequest):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM app_permissions WHERE id = ?", (perm_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="App permission record not found")
        bg = int(payload.background_access) if payload.background_access is not None else row["background_access"]
        blocked = int(payload.tracking_blocked) if payload.tracking_blocked is not None else row["tracking_blocked"]
        risk = "Low" if (blocked == 1 and bg == 0) else "Medium" if (blocked == 1 or bg == 0) else row["risk_level"]
        conn.execute(
            "UPDATE app_permissions SET background_access = ?, tracking_blocked = ?, risk_level = ? WHERE id = ?",
            (bg, blocked, risk, perm_id),
        )
        conn.commit()
        updated = dict(conn.execute("SELECT * FROM app_permissions WHERE id = ?", (perm_id,)).fetchone())
        updated["permissions"] = json.loads(updated.get("permissions_json") or "[]")
        return {"item": updated}
    finally:
        conn.close()


@app.get("/api/wellbeing/screen-time")
def get_screen_time():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    conn = get_connection()
    try:
        today_apps = _rows_to_dicts(conn.execute("SELECT * FROM screen_time_records WHERE record_date = ? ORDER BY minutes DESC", (today,)).fetchall())
        weekly = _rows_to_dicts(
            conn.execute(
                "SELECT record_date, SUM(minutes) as total_minutes FROM screen_time_records GROUP BY record_date ORDER BY record_date DESC LIMIT 7"
            ).fetchall()
        )
        return {"todayApps": today_apps, "weekly": list(reversed(weekly)), "dailyGoalMinutes": 240, "breakReminderMinutes": 45}
    finally:
        conn.close()


@app.post("/api/wellbeing/screen-time", status_code=201)
def log_screen_time(payload: ScreenTimeRequest):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    conn = get_connection()
    try:
        cur = conn.execute(
            "INSERT INTO screen_time_records (app_name, category, minutes, record_date) VALUES (?, ?, ?, ?)",
            (payload.app_name, payload.category, payload.minutes, today),
        )
        conn.commit()
        return {"item": dict(conn.execute("SELECT * FROM screen_time_records WHERE id = ?", (cur.lastrowid,)).fetchone())}
    finally:
        conn.close()


@app.get("/api/automation/rules")
def get_automation_rules():
    conn = get_connection()
    try:
        rules = _rows_to_dicts(conn.execute("SELECT * FROM automation_rules ORDER BY id ASC").fetchall())
        return {"rules": rules}
    finally:
        conn.close()


@app.post("/api/automation/rules", status_code=201)
def create_automation_rule(payload: AutomationRuleRequest):
    conn = get_connection()
    try:
        cur = conn.execute(
            "INSERT INTO automation_rules (name, category, trigger_condition, action_summary, enabled) VALUES (?, ?, ?, ?, 1)",
            (payload.name, payload.category, payload.trigger_condition, payload.action_summary),
        )
        conn.commit()
        return {"rule": dict(conn.execute("SELECT * FROM automation_rules WHERE id = ?", (cur.lastrowid,)).fetchone())}
    finally:
        conn.close()


@app.get("/api/notifications")
def get_notifications():
    conn = get_connection()
    try:
        items = _rows_to_dicts(conn.execute("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 40").fetchall())
        return {"items": items}
    finally:
        conn.close()


@app.put("/api/notifications/{notif_id}/read")
def mark_notification_read(notif_id: int):
    conn = get_connection()
    try:
        conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notif_id,))
        conn.commit()
        return {"updated": True}
    finally:
        conn.close()


@app.get("/api/settings")
def get_settings():
    conn = get_connection()
    try:
        rows = conn.execute("SELECT setting_key, setting_value FROM user_settings").fetchall()
        user = dict(conn.execute("SELECT * FROM users LIMIT 1").fetchone())
        return {"settings": {r["setting_key"]: r["setting_value"] for r in rows}, "user": user}
    finally:
        conn.close()


@app.put("/api/settings")
def update_settings(payload: SettingsUpdateRequest):
    conn = get_connection()
    try:
        if payload.settings:
            for k, v in payload.settings.items():
                conn.execute(
                    """
                    INSERT INTO user_settings (setting_key, setting_value, updated_at)
                    VALUES (?, ?, datetime('now'))
                    ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')
                    """,
                    (k[:60], str(v)[:120]),
                )
        conn.commit()
        return get_settings()
    finally:
        conn.close()


@app.post("/api/assistant/chat", status_code=201)
def assistant_chat(payload: AssistantChatRequest):
    conn = get_connection()
    try:
        conn.execute("INSERT INTO assistant_messages (role, content, engine) VALUES ('user', ?, 'user')", (payload.message,))
        device = dict(conn.execute("SELECT * FROM device_info WHERE id = 1").fetchone())
        health = conn.execute("SELECT * FROM health_activities ORDER BY activity_date DESC LIMIT 1").fetchone()
        open_alerts = conn.execute("SELECT COUNT(*) FROM security_alerts WHERE status = 'open'").fetchone()[0]
        context = {
            "securityScore": max(35, min(100, 98 - open_alerts * 8)),
            "openAlertsCount": open_alerts,
            "device": device,
            "healthToday": dict(health) if health else {},
        }
        result = generate_assistant_reply(payload.message, context)
        cur = conn.execute(
            "INSERT INTO assistant_messages (role, content, engine) VALUES ('assistant', ?, ?)",
            (result["reply"], result["engine"]),
        )
        conn.commit()
        msg = dict(conn.execute("SELECT * FROM assistant_messages WHERE id = ?", (cur.lastrowid,)).fetchone())
        return {"message": msg, "engine": result["engine"], "fallbackReason": result.get("fallbackReason")}
    finally:
        conn.close()

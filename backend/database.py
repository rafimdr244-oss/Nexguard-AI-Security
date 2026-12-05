import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "nexa_imanager.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                plan TEXT NOT NULL DEFAULT 'Personal Pro',
                device_label TEXT NOT NULL DEFAULT 'Primary Workstation & Mobile Sync',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS device_info (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                device_name TEXT NOT NULL,
                os_version TEXT NOT NULL,
                processor TEXT NOT NULL,
                storage_total_gb REAL NOT NULL,
                storage_used_gb REAL NOT NULL,
                ram_total_gb REAL NOT NULL,
                ram_used_gb REAL NOT NULL,
                battery_level INTEGER NOT NULL,
                battery_charging INTEGER NOT NULL DEFAULT 0,
                cpu_temp_c REAL NOT NULL DEFAULT 37.4,
                performance_score INTEGER NOT NULL DEFAULT 88,
                last_optimized_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS storage_files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_name TEXT NOT NULL,
                category TEXT NOT NULL,
                size_mb REAL NOT NULL,
                location TEXT NOT NULL,
                recommendation TEXT NOT NULL,
                last_accessed TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS spam_scans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                scan_type TEXT NOT NULL CHECK (scan_type IN ('sms', 'url')),
                sender_or_source TEXT NOT NULL,
                content TEXT NOT NULL,
                spam_score INTEGER NOT NULL,
                classification TEXT NOT NULL CHECK (classification IN ('Safe', 'Suspicious', 'Dangerous')),
                explanation TEXT NOT NULL,
                indicators_json TEXT NOT NULL DEFAULT '[]',
                engine TEXT NOT NULL DEFAULT 'gemini-ai',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS health_activities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                activity_date TEXT NOT NULL,
                steps INTEGER NOT NULL,
                distance_km REAL NOT NULL,
                calories_kcal INTEGER NOT NULL,
                active_minutes INTEGER NOT NULL,
                activity_type TEXT NOT NULL DEFAULT 'Walking & Daily Movement',
                source TEXT NOT NULL DEFAULT 'Simulated Demo'
            );

            CREATE TABLE IF NOT EXISTS heart_rate_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                bpm INTEGER NOT NULL,
                zone TEXT NOT NULL,
                source TEXT NOT NULL DEFAULT 'Simulated Demo (Non-Medical)',
                measured_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS security_alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                recommendation TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS app_permissions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                app_name TEXT NOT NULL,
                package_id TEXT NOT NULL,
                category TEXT NOT NULL,
                permissions_json TEXT NOT NULL,
                risk_level TEXT NOT NULL CHECK (risk_level IN ('Low', 'Medium', 'High')),
                background_access INTEGER NOT NULL DEFAULT 1,
                tracking_blocked INTEGER NOT NULL DEFAULT 0,
                last_accessed TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS screen_time_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                app_name TEXT NOT NULL,
                category TEXT NOT NULL,
                minutes INTEGER NOT NULL,
                record_date TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS automation_rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                trigger_condition TEXT NOT NULL,
                action_summary TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                last_triggered TEXT
            );

            CREATE TABLE IF NOT EXISTS user_settings (
                setting_key TEXT PRIMARY KEY,
                setting_value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'danger', 'success')),
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS assistant_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                engine TEXT DEFAULT 'gemini-ai',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )
        seed_if_empty(conn)
        conn.commit()
    finally:
        conn.close()


def _days_ago(days: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")


def seed_if_empty(conn: sqlite3.Connection) -> None:
    if conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        conn.execute(
            "INSERT INTO users (name, email, plan, device_label) VALUES (?, ?, ?, ?)",
            ("Alex Morgan", "alex.morgan@nexa-device.local", "Personal Intelligence Suite", "NEXA Paired Mobile & Web Client"),
        )

    if conn.execute("SELECT COUNT(*) FROM device_info").fetchone()[0] == 0:
        conn.execute(
            """
            INSERT INTO device_info (
                id, device_name, os_version, processor, storage_total_gb, storage_used_gb,
                ram_total_gb, ram_used_gb, battery_level, battery_charging, cpu_temp_c, performance_score
            ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            ("NEXA One Pro (Web Companion)", "Cross-Platform Browser Runtime", "Multi-Core Adaptive Engine", 256, 174.6, 12, 7.4, 78, 1, 36.8, 86),
        )

    if conn.execute("SELECT COUNT(*) FROM health_activities").fetchone()[0] == 0:
        for idx, steps in enumerate([8420, 10240, 7680, 11350, 9120, 6890, 8640]):
            days_back = 6 - idx
            conn.execute(
                """
                INSERT INTO health_activities (activity_date, steps, distance_km, calories_kcal, active_minutes, activity_type, source)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (_days_ago(days_back), steps, round(steps * 0.00076, 2), round(steps * 0.044 + 120), round(steps / 115), "Daily Activity", "Simulated Demo"),
            )

    if conn.execute("SELECT COUNT(*) FROM heart_rate_records").fetchone()[0] == 0:
        for bpm in [68, 72, 84, 70]:
            conn.execute(
                "INSERT INTO heart_rate_records (bpm, zone, source) VALUES (?, ?, ?)",
                (bpm, "Normal Resting" if bpm <= 85 else "Light Cardio", "Simulated Demo (Non-Medical)"),
            )

    if conn.execute("SELECT COUNT(*) FROM spam_scans").fetchone()[0] == 0:
        conn.execute(
            """
            INSERT INTO spam_scans (scan_type, sender_or_source, content, spam_score, classification, explanation, indicators_json, engine)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "sms",
                "+1 (888) 402-9183",
                "URGENT: Verify your bank identity immediately at http://secure-bank-verify-login.xyz/auth",
                94,
                "Dangerous",
                "Phishing SMS using urgency and an unverified .xyz link.",
                json.dumps(["Urgent threat language", "Suspicious .xyz TLD"]),
                "gemini-ai",
            ),
        )

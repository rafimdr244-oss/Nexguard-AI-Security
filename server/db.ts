import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'nexa_imanager.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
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
  `);

  seedInitialData();
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function seedInitialData() {
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    db.prepare(`
      INSERT INTO users (name, email, plan, device_label)
      VALUES (?, ?, ?, ?)
    `).run('Alex Morgan', 'alex.morgan@nexa-device.local', 'Personal Intelligence Suite', 'NEXA Paired Mobile & Web Client');
  }

  const deviceCount = (db.prepare('SELECT COUNT(*) as c FROM device_info').get() as { c: number }).c;
  if (deviceCount === 0) {
    db.prepare(`
      INSERT INTO device_info (
        id, device_name, os_version, processor, storage_total_gb, storage_used_gb,
        ram_total_gb, ram_used_gb, battery_level, battery_charging, cpu_temp_c, performance_score
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('NEXA One Pro (Web Companion)', 'Browser Runtime / Cross-Platform', 'Multi-Core Adaptive Engine', 256, 174.6, 12, 7.4, 78, 1, 36.8, 86);
  }

  const storageCount = (db.prepare('SELECT COUNT(*) as c FROM storage_files').get() as { c: number }).c;
  if (storageCount === 0) {
    const insertFile = db.prepare(`
      INSERT INTO storage_files (file_name, category, size_mb, location, recommendation, last_accessed)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const sampleFiles = [
      ['4K_Conference_Recording_Raw.mp4', 'Large Media', 1840, 'Downloads/Video', 'Archive to cloud or compress', daysAgoIso(18)],
      ['Offline_Map_Package_2025.bin', 'Cached Package', 920, 'App Cache/Maps', 'Safe to clear — outdated cache', daysAgoIso(45)],
      ['Installer_Archive_OldBuild.zip', 'Unnecessary Download', 645, 'Downloads', 'Remove unused installer package', daysAgoIso(32)],
      ['Duplicate_Photo_Burst_09.tar', 'Duplicate Backup', 512, 'Backups/Local', 'Verify primary copy then remove', daysAgoIso(27)],
      ['Temp_Social_Media_Cache.db', 'App Cache', 438, 'System/Cache', 'Safe temporary cache cleanup', daysAgoIso(3)],
      ['Podcast_Episodes_Played.m4a', 'Old Media', 295, 'Media/Audio', 'Clear already-played episodes', daysAgoIso(14)],
    ];
    for (const f of sampleFiles) insertFile.run(...f);
  }

  const spamCount = (db.prepare('SELECT COUNT(*) as c FROM spam_scans').get() as { c: number }).c;
  if (spamCount === 0) {
    const insertScan = db.prepare(`
      INSERT INTO spam_scans (scan_type, sender_or_source, content, spam_score, classification, explanation, indicators_json, engine, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const samples = [
      [
        'sms',
        '+1 (888) 402-9183',
        'URGENT: Your bank account has been temporarily suspended. Verify your identity immediately at http://secure-bank-verify-login.xyz/auth to avoid permanent closure.',
        94,
        'Dangerous',
        'High-confidence phishing SMS using artificial urgency, account suspension threats, and a non-official .xyz verification link.',
        JSON.stringify(['Urgent account threat', 'Suspicious .xyz TLD', 'Credential harvesting link', 'Unverified numeric sender']),
        'gemini-ai',
        new Date(Date.now() - 1000 * 60 * 42).toISOString(),
      ],
      [
        'url',
        'URL Scanner',
        'https://paypa1-resolution-center.top/confirm-card',
        91,
        'Dangerous',
        'Typosquatted domain impersonating PayPal ("paypa1" with numeral 1) hosted on a high-risk .top domain requesting card confirmation.',
        JSON.stringify(['Brand impersonation (typosquat)', 'High-risk TLD (.top)', 'Sensitive credential path']),
        'gemini-ai',
        new Date(Date.now() - 1000 * 60 * 135).toISOString(),
      ],
      [
        'sms',
        'PromoDeals',
        'Congrats! You have been selected for a complimentary $500 gift voucher. Reply CLAIM or tap bit.ly/claim-500-now before midnight!',
        68,
        'Suspicious',
        'Classic prize-lure marketing spam featuring an unverified shortened link and countdown pressure.',
        JSON.stringify(['Unsolicited prize claim', 'Obfuscated short URL', 'Time-pressure phrasing']),
        'rule-based-fallback',
        new Date(Date.now() - 1000 * 60 * 320).toISOString(),
      ],
      [
        'sms',
        'City Dental Clinic',
        'Reminder: Your dental checkup with Dr. Lin is scheduled for tomorrow at 10:30 AM. Reply C to confirm or call our front desk to reschedule.',
        8,
        'Safe',
        'Standard appointment reminder with no suspicious links, financial requests, or urgent credential prompts.',
        JSON.stringify(['No external links', 'Normal appointment context']),
        'gemini-ai',
        new Date(Date.now() - 1000 * 60 * 640).toISOString(),
      ],
    ];
    for (const s of samples) insertScan.run(...s);
  }

  const healthCount = (db.prepare('SELECT COUNT(*) as c FROM health_activities').get() as { c: number }).c;
  if (healthCount === 0) {
    const insertHealth = db.prepare(`
      INSERT INTO health_activities (activity_date, steps, distance_km, calories_kcal, active_minutes, activity_type, source)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const baseSteps = [8420, 10240, 7680, 11350, 9120, 6890, 10840, 9540, 8190, 12100, 7450, 9870, 8930, 8640];
    baseSteps.forEach((steps, idx) => {
      const daysBack = baseSteps.length - 1 - idx;
      const dist = Number((steps * 0.00076).toFixed(2));
      const cal = Math.round(steps * 0.044 + 120);
      const mins = Math.round(steps / 115);
      insertHealth.run(daysAgoIso(daysBack), steps, dist, cal, mins, daysBack === 0 ? 'Walking & Morning Run' : 'Daily Activity', 'Simulated Demo');
    });
  }

  const hrCount = (db.prepare('SELECT COUNT(*) as c FROM heart_rate_records').get() as { c: number }).c;
  if (hrCount === 0) {
    const insertHr = db.prepare(`
      INSERT INTO heart_rate_records (bpm, zone, source, measured_at)
      VALUES (?, ?, ?, ?)
    `);
    const readings = [64, 68, 72, 86, 112, 94, 76, 71, 67, 70];
    readings.forEach((bpm, idx) => {
      const zone = bpm < 60 ? 'Resting' : bpm <= 85 ? 'Normal Resting' : bpm <= 115 ? 'Light Cardio' : 'Elevated';
      const ts = new Date(Date.now() - (readings.length - idx) * 1000 * 60 * 55).toISOString();
      insertHr.run(bpm, zone, 'Simulated Demo (Non-Medical)', ts);
    });
  }

  const alertCount = (db.prepare('SELECT COUNT(*) as c FROM security_alerts').get() as { c: number }).c;
  if (alertCount === 0) {
    const insertAlert = db.prepare(`
      INSERT INTO security_alerts (title, severity, category, description, recommendation, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const alerts = [
      ['Background location access by WeatherNow', 'High', 'Privacy & Permissions', 'WeatherNow requested continuous GPS location 28 times while screen was off in the last 24 hours.', 'Restrict location permission to "Only While Using App" in Privacy Center.', 'open', new Date(Date.now() - 1000 * 60 * 90).toISOString()],
      ['Phishing URL intercepted in SMS history', 'Critical', 'Phishing Defense', 'Link "paypa1-resolution-center.top" matched brand typosquatting heuristics and credential trap signatures.', 'Do not open the link; block sender and enable strict URL pre-screening.', 'open', new Date(Date.now() - 1000 * 60 * 140).toISOString()],
      ['Unencrypted public Wi-Fi profile saved', 'Medium', 'Network Hygiene', 'Auto-join is enabled for an open public hotspot ("Airport_Free_WiFi").', 'Disable auto-join for unencrypted networks and route traffic via VPN.', 'open', new Date(Date.now() - 1000 * 60 * 390).toISOString()],
      ['Clipboard read attempt blocked', 'Low', 'App Behavior', 'QuickShop Promo attempted to inspect clipboard contents on foreground launch.', 'Keep clipboard access prompts enabled for shopping applications.', 'resolved', new Date(Date.now() - 1000 * 60 * 1200).toISOString()],
    ];
    for (const a of alerts) insertAlert.run(...a);
  }

  const permCount = (db.prepare('SELECT COUNT(*) as c FROM app_permissions').get() as { c: number }).c;
  if (permCount === 0) {
    const insertPerm = db.prepare(`
      INSERT INTO app_permissions (app_name, package_id, category, permissions_json, risk_level, background_access, tracking_blocked, last_accessed)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const apps = [
      ['WeatherNow Free', 'com.weathernow.free', 'Utilities', JSON.stringify(['Always Location', 'Background Data', 'Device ID', 'Ad Tracking']), 'High', 1, 0, '12 mins ago'],
      ['QuickShop Promo', 'com.quickshop.deals', 'Shopping', JSON.stringify(['Clipboard Read', 'Contacts', 'Camera', 'Approximate Location']), 'High', 1, 0, '48 mins ago'],
      ['PulseSocial Stream', 'com.pulsesocial.app', 'Social', JSON.stringify(['Camera', 'Microphone', 'Photos', 'Background Refresh']), 'Medium', 1, 0, '8 mins ago'],
      ['CloudNotes Workspace', 'io.cloudnotes.pro', 'Productivity', JSON.stringify(['Local Storage', 'Notifications']), 'Low', 0, 1, '1 hour ago'],
      ['NovaFit Companion', 'com.novafit.wear', 'Health', JSON.stringify(['Bluetooth LE', 'Motion Sensors', 'Notifications']), 'Low', 1, 1, '4 mins ago'],
      ['FlashLight Ultra', 'net.flashlight.ultra', 'Tools', JSON.stringify(['Camera', 'Contacts', 'Precise Location']), 'High', 1, 0, 'Yesterday'],
    ];
    for (const p of apps) insertPerm.run(...p);
  }

  const stCount = (db.prepare('SELECT COUNT(*) as c FROM screen_time_records').get() as { c: number }).c;
  if (stCount === 0) {
    const insertSt = db.prepare(`
      INSERT INTO screen_time_records (app_name, category, minutes, record_date)
      VALUES (?, ?, ?, ?)
    `);
    const today = daysAgoIso(0);
    const todayApps: [string, string, number][] = [
      ['Workspace IDE & Docs', 'Productivity', 94],
      ['PulseSocial Stream', 'Social', 68],
      ['StreamFlow Video', 'Entertainment', 52],
      ['Mail & Messaging', 'Communication', 41],
      ['Browser Research', 'Productivity', 38],
      ['QuickShop Promo', 'Shopping', 19],
    ];
    for (const [app, cat, mins] of todayApps) {
      insertSt.run(app, cat, mins, today);
    }
    const priorTotals = [285, 340, 260, 310, 295, 245];
    priorTotals.forEach((total, i) => {
      const dateStr = daysAgoIso(i + 1);
      insertSt.run('Workspace IDE & Docs', 'Productivity', Math.round(total * 0.34), dateStr);
      insertSt.run('PulseSocial Stream', 'Social', Math.round(total * 0.25), dateStr);
      insertSt.run('StreamFlow Video', 'Entertainment', Math.round(total * 0.21), dateStr);
      insertSt.run('Mail & Messaging', 'Communication', Math.round(total * 0.20), dateStr);
    });
  }

  const autoCount = (db.prepare('SELECT COUNT(*) as c FROM automation_rules').get() as { c: number }).c;
  if (autoCount === 0) {
    const insertAuto = db.prepare(`
      INSERT INTO automation_rules (name, category, trigger_condition, action_summary, enabled, last_triggered)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const rules = [
      ['Adaptive Low-Battery Guard', 'Battery', 'Battery drops below 20% while unplugged', 'Throttle background refresh, dim display suggestions, and pause heavy sync', 1, 'Yesterday, 9:14 PM'],
      ['Storage Threshold Alert', 'Storage', 'Used storage exceeds 75% capacity', 'Identify cached files > 250 MB and surface cleanup recommendation', 1, 'Today, 8:00 AM'],
      ['Daily Movement Nudge', 'Health', 'Under 50% step goal by 4:00 PM', 'Send gentle 15-minute walk reminder notification', 1, 'Yesterday, 4:00 PM'],
      ['Scam Shield High-Risk Alert', 'Security', 'Scan detects score >= 75 (Dangerous)', 'Create immediate security alert and log threat summary', 1, 'Today, 10:18 AM'],
      ['Deep Focus Evening Schedule', 'Focus', 'Weekdays 9:00 PM – 11:00 PM', 'Silence non-urgent notifications and dim social app distractions', 0, 'Not yet triggered'],
    ];
    for (const r of rules) insertAuto.run(...r);
  }

  const settingsCount = (db.prepare('SELECT COUNT(*) as c FROM user_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    const defaults: Record<string, string> = {
      theme: 'dark',
      daily_step_goal: '10000',
      daily_calorie_goal: '550',
      daily_screen_limit_min: '240',
      break_reminder_interval_min: '45',
      focus_schedule_start: '21:00',
      focus_schedule_end: '23:00',
      notify_security_alerts: 'true',
      notify_spam_warnings: 'true',
      notify_storage_warnings: 'true',
      notify_health_nudges: 'true',
      notify_break_reminders: 'true',
      wearable_demo_mode: 'true',
      ai_fallback_enabled: 'true',
    };
    const insertSetting = db.prepare('INSERT INTO user_settings (setting_key, setting_value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(defaults)) insertSetting.run(k, v);
  }

  const notifCount = (db.prepare('SELECT COUNT(*) as c FROM notifications').get() as { c: number }).c;
  if (notifCount === 0) {
    const insertNotif = db.prepare(`
      INSERT INTO notifications (title, message, category, severity, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const items = [
      ['Dangerous SMS Phishing Detected', 'Blocked analysis flagged a fake bank verification link with 94% spam probability.', 'Spam Shield', 'danger', 0, new Date(Date.now() - 1000 * 60 * 35).toISOString()],
      ['Storage Optimization Ready', '4.65 GB of large media and outdated cache files are ready for review in Device Manager.', 'Device', 'warning', 0, new Date(Date.now() - 1000 * 60 * 110).toISOString()],
      ['Daily Step Progress: 86%', 'You have logged 8,640 of 10,000 steps today. A short 15-minute walk completes your goal.', 'Health', 'success', 0, new Date(Date.now() - 1000 * 60 * 180).toISOString()],
      ['High-Risk App Permissions Found', '3 installed apps request background location or clipboard access.', 'Privacy', 'warning', 1, new Date(Date.now() - 1000 * 60 * 360).toISOString()],
    ];
    for (const n of items) insertNotif.run(...n);
  }

  const msgCount = (db.prepare('SELECT COUNT(*) as c FROM assistant_messages').get() as { c: number }).c;
  if (msgCount === 0) {
    db.prepare(`
      INSERT INTO assistant_messages (role, content, engine)
      VALUES (?, ?, ?)
    `).run(
      'assistant',
      'Welcome to NEXA iManager AI. I have direct read access to your current security alerts, spam scan history, storage status, health activity summary, and screen-time metrics. Ask me to explain a suspicious message, audit your privacy risks, or summarize your daily activity.',
      'system'
    );
  }
}

export default db;

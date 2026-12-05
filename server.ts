import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import db, { initDatabase } from './server/db.ts';
import {
  analyzeSmsWithAI,
  analyzeUrlWithAI,
  generateAssistantResponse,
} from './server/ai.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// Helper to compute live security score from database state
function computeSecurityOverview() {
  const alerts = db.prepare('SELECT * FROM security_alerts ORDER BY created_at DESC').all() as any[];
  const openAlerts = alerts.filter((a) => a.status === 'open');
  const perms = db.prepare('SELECT * FROM app_permissions').all() as any[];
  const highRiskApps = perms.filter((p) => p.risk_level === 'High' && !p.tracking_blocked);
  const dangerousScans = (
    db.prepare("SELECT COUNT(*) as c FROM spam_scans WHERE classification = 'Dangerous'").get() as { c: number }
  ).c;

  let score = 98;
  for (const alert of openAlerts) {
    if (alert.severity === 'Critical') score -= 12;
    else if (alert.severity === 'High') score -= 8;
    else if (alert.severity === 'Medium') score -= 5;
    else score -= 2;
  }
  score -= highRiskApps.length * 4;
  score = Math.max(32, Math.min(100, score));

  const status = score >= 85 ? 'Protected' : score >= 65 ? 'Attention Advised' : 'Action Required';

  const recommendations = [
    ...(highRiskApps.length > 0
      ? [
          {
            id: 'rec-perms',
            title: `Restrict ${highRiskApps.length} high-risk application permission profiles`,
            impact: '+12 pts',
            module: 'privacy',
            description: 'Disable background location and enable tracker protection for flagged utilities.',
          },
        ]
      : []),
    ...(openAlerts.length > 0
      ? [
          {
            id: 'rec-alerts',
            title: `Review and resolve ${openAlerts.length} active security alerts`,
            impact: '+15 pts',
            module: 'security',
            description: 'Inspect flagged phishing links and saved open Wi-Fi network profiles.',
          },
        ]
      : []),
    {
      id: 'rec-spam',
      title: 'Pre-screen unknown banking & delivery links in Spam Shield',
      impact: 'Preventive',
      module: 'spam',
      description: `${dangerousScans} dangerous threats have been logged in your scan archive.`,
    },
  ];

  return { score, status, alerts, openAlertsCount: openAlerts.length, highRiskAppsCount: highRiskApps.length, dangerousScans, recommendations };
}

function getSettingsMap(): Record<string, string> {
  const rows = db.prepare('SELECT setting_key, setting_value FROM user_settings').all() as { setting_key: string; setting_value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.setting_key] = r.setting_value;
  return map;
}

function buildAssistantContext() {
  const sec = computeSecurityOverview();
  const device = db.prepare('SELECT * FROM device_info WHERE id = 1').get() as any;
  const files = db.prepare('SELECT size_mb FROM storage_files').all() as { size_mb: number }[];
  const reclaimableMb = Math.round(files.reduce((sum, f) => sum + f.size_mb, 0));
  const healthToday = db.prepare('SELECT * FROM health_activities ORDER BY activity_date DESC LIMIT 1').get() as any;
  const latestHr = db.prepare('SELECT * FROM heart_rate_records ORDER BY measured_at DESC LIMIT 1').get() as any;
  const spamCounts = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN classification = 'Dangerous' THEN 1 ELSE 0 END) as dangerous,
      SUM(CASE WHEN classification = 'Suspicious' THEN 1 ELSE 0 END) as suspicious,
      SUM(CASE WHEN classification = 'Safe' THEN 1 ELSE 0 END) as safe
    FROM spam_scans
  `).get() as any;
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayScreen = db.prepare('SELECT COALESCE(SUM(minutes), 0) as total FROM screen_time_records WHERE record_date = ?').get(todayIso) as { total: number };
  const settings = getSettingsMap();

  return {
    securityScore: sec.score,
    securityStatus: sec.status,
    openAlertsCount: sec.openAlertsCount,
    openAlertTitles: sec.alerts.filter((a) => a.status === 'open').map((a) => a.title),
    highRiskAppsCount: sec.highRiskAppsCount,
    device,
    reclaimableMb,
    healthToday,
    latestBpm: latestHr?.bpm ?? 70,
    spamSummary: spamCounts,
    todayScreenMinutes: todayScreen.total,
    stepGoal: Number(settings.daily_step_goal || 10000),
    screenLimitMinutes: Number(settings.daily_screen_limit_min || 240),
    breakInterval: Number(settings.break_reminder_interval_min || 45),
  };
}

// ==========================================
// 1. DASHBOARD SUMMARY
// ==========================================
app.get('/api/dashboard/summary', (_req, res) => {
  try {
    const user = db.prepare('SELECT * FROM users LIMIT 1').get();
    const device = db.prepare('SELECT * FROM device_info WHERE id = 1').get();
    const security = computeSecurityOverview();
    const healthHistory = db.prepare('SELECT * FROM health_activities ORDER BY activity_date DESC LIMIT 7').all().reverse();
    const latestHr = db.prepare('SELECT * FROM heart_rate_records ORDER BY measured_at DESC LIMIT 1').get();
    const recentScans = db.prepare('SELECT * FROM spam_scans ORDER BY created_at DESC LIMIT 4').all();
    const unreadNotifications = (db.prepare('SELECT COUNT(*) as c FROM notifications WHERE is_read = 0').get() as { c: number }).c;
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayScreen = db.prepare('SELECT COALESCE(SUM(minutes), 0) as total FROM screen_time_records WHERE record_date = ?').get(todayIso) as { total: number };
    const settings = getSettingsMap();
    const automationActive = (db.prepare('SELECT COUNT(*) as c FROM automation_rules WHERE enabled = 1').get() as { c: number }).c;

    res.json({
      user,
      device,
      security: {
        score: security.score,
        status: security.status,
        openAlertsCount: security.openAlertsCount,
        highRiskAppsCount: security.highRiskAppsCount,
        dangerousScans: security.dangerousScans,
      },
      healthHistory,
      latestHeartRate: latestHr,
      recentScans,
      unreadNotifications,
      todayScreenMinutes: todayScreen.total,
      automationActiveCount: automationActive,
      settings,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load dashboard summary' });
  }
});

// ==========================================
// 2. SPAM SHIELD & URL SCANNING
// ==========================================
app.get('/api/spam/history', (_req, res) => {
  const rows = db.prepare('SELECT * FROM spam_scans ORDER BY created_at DESC LIMIT 50').all() as any[];
  const formatted = rows.map((r) => ({
    ...r,
    indicators: (() => {
      try {
        return JSON.parse(r.indicators_json || '[]');
      } catch {
        return [];
      }
    })(),
  }));
  res.json({ items: formatted });
});

app.post('/api/spam/scan-message', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const sender = typeof req.body?.sender === 'string' ? req.body.sender.trim().slice(0, 80) : 'Manual Input';
  if (!message || message.length > 4000) {
    return res.status(400).json({ error: 'Please provide a valid message (1 to 4000 characters).' });
  }

  const analysis = await analyzeSmsWithAI(message, sender);
  const info = db
    .prepare(
      `INSERT INTO spam_scans (scan_type, sender_or_source, content, spam_score, classification, explanation, indicators_json, engine)
       VALUES ('sms', ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(sender || 'Unknown Sender', message, analysis.spam_score, analysis.classification, analysis.explanation, JSON.stringify(analysis.indicators), analysis.engine);

  if (analysis.classification === 'Dangerous') {
    db.prepare(
      `INSERT INTO notifications (title, message, category, severity)
       VALUES (?, ?, 'Spam Shield', 'danger')`
    ).run('Dangerous Message Flagged', `Scan scored ${analysis.spam_score}% spam risk from ${sender || 'Unknown'}.`);
    db.prepare(
      `INSERT INTO security_alerts (title, severity, category, description, recommendation)
       VALUES (?, 'High', 'Phishing Defense', ?, ?)`
    ).run(`Suspicious SMS from ${sender || 'Unknown'}`, analysis.explanation, 'Block sender and do not follow embedded instructions or links.');
  }

  const saved = db.prepare('SELECT * FROM spam_scans WHERE id = ?').get(info.lastInsertRowid) as any;
  res.status(201).json({
    item: { ...saved, indicators: analysis.indicators },
    fallbackReason: analysis.fallbackReason,
  });
});

app.post('/api/spam/scan-url', async (req, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!url || url.length > 1000) {
    return res.status(400).json({ error: 'Please provide a valid URL to scan (max 1000 characters).' });
  }

  const analysis = await analyzeUrlWithAI(url);
  const info = db
    .prepare(
      `INSERT INTO spam_scans (scan_type, sender_or_source, content, spam_score, classification, explanation, indicators_json, engine)
       VALUES ('url', 'URL Scanner', ?, ?, ?, ?, ?, ?)`
    )
    .run(url, analysis.spam_score, analysis.classification, analysis.explanation, JSON.stringify(analysis.indicators), analysis.engine);

  if (analysis.classification === 'Dangerous') {
    db.prepare(
      `INSERT INTO notifications (title, message, category, severity)
       VALUES (?, ?, 'Spam Shield', 'danger')`
    ).run('Unsafe URL Detected', `Scanned URL scored ${analysis.spam_score}% phishing risk.`);
  }

  const saved = db.prepare('SELECT * FROM spam_scans WHERE id = ?').get(info.lastInsertRowid) as any;
  res.status(201).json({
    item: { ...saved, indicators: analysis.indicators },
    fallbackReason: analysis.fallbackReason,
  });
});

app.delete('/api/spam/history/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid scan ID' });
  db.prepare('DELETE FROM spam_scans WHERE id = ?').run(id);
  res.json({ deleted: true, id });
});

// ==========================================
// 3. SMART HEALTH MONITORING
// ==========================================
app.get('/api/health/activities', (_req, res) => {
  const activities = db.prepare('SELECT * FROM health_activities ORDER BY activity_date DESC LIMIT 30').all();
  const heartRates = db.prepare('SELECT * FROM heart_rate_records ORDER BY measured_at DESC LIMIT 20').all();
  const settings = getSettingsMap();
  res.json({
    activities,
    heartRates,
    goals: {
      dailySteps: Number(settings.daily_step_goal || 10000),
      dailyCalories: Number(settings.daily_calorie_goal || 550),
    },
  });
});

app.post('/api/health/activities', (req, res) => {
  const steps = Number(req.body?.steps);
  const activeMinutes = Number(req.body?.active_minutes ?? Math.round(steps / 115));
  const activityType = typeof req.body?.activity_type === 'string' ? req.body.activity_type.trim().slice(0, 80) : 'Walking & Running';
  const source = typeof req.body?.source === 'string' ? req.body.source.trim().slice(0, 60) : 'Manual / Motion Entry';
  const activityDate = typeof req.body?.activity_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.activity_date)
    ? req.body.activity_date
    : new Date().toISOString().slice(0, 10);

  if (!Number.isFinite(steps) || steps < 0 || steps > 150000) {
    return res.status(400).json({ error: 'Steps must be a number between 0 and 150,000.' });
  }

  const distanceKm = Number((req.body?.distance_km ?? steps * 0.00076).toFixed(2));
  const caloriesKcal = Math.round(req.body?.calories_kcal ?? steps * 0.044 + 80);

  const existing = db.prepare('SELECT id, steps, distance_km, calories_kcal, active_minutes FROM health_activities WHERE activity_date = ?').get(activityDate) as any;
  if (existing && req.body?.mode !== 'replace') {
    const updatedSteps = existing.steps + Math.round(steps);
    const updatedDist = Number((existing.distance_km + distanceKm).toFixed(2));
    const updatedCal = existing.calories_kcal + caloriesKcal;
    const updatedMin = existing.active_minutes + Math.max(1, Math.round(activeMinutes));
    db.prepare(
      `UPDATE health_activities SET steps = ?, distance_km = ?, calories_kcal = ?, active_minutes = ?, activity_type = ?, source = ? WHERE id = ?`
    ).run(updatedSteps, updatedDist, updatedCal, updatedMin, activityType, source, existing.id);
    const updated = db.prepare('SELECT * FROM health_activities WHERE id = ?').get(existing.id);
    return res.status(200).json({ item: updated });
  }

  const info = db
    .prepare(
      `INSERT INTO health_activities (activity_date, steps, distance_km, calories_kcal, active_minutes, activity_type, source)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(activityDate, Math.round(steps), distanceKm, caloriesKcal, Math.max(1, Math.round(activeMinutes)), activityType, source);
  const created = db.prepare('SELECT * FROM health_activities WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ item: created });
});

app.post('/api/health/heart-rate', (req, res) => {
  const bpm = Number(req.body?.bpm);
  const source = typeof req.body?.source === 'string' ? req.body.source.trim().slice(0, 80) : 'Simulated Demo (Non-Medical)';
  if (!Number.isFinite(bpm) || bpm < 35 || bpm > 220) {
    return res.status(400).json({ error: 'Heart rate BPM must be between 35 and 220.' });
  }
  const zone = bpm < 60 ? 'Resting' : bpm <= 85 ? 'Normal Resting' : bpm <= 115 ? 'Light Cardio' : 'Elevated';
  const info = db.prepare('INSERT INTO heart_rate_records (bpm, zone, source) VALUES (?, ?, ?)').run(Math.round(bpm), zone, source);
  const created = db.prepare('SELECT * FROM heart_rate_records WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ item: created });
});

app.delete('/api/health/activities/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
  db.prepare('DELETE FROM health_activities WHERE id = ?').run(id);
  res.json({ deleted: true, id });
});

// ==========================================
// 4. DEVICE PERFORMANCE CENTER
// ==========================================
app.get('/api/device', (_req, res) => {
  const device = db.prepare('SELECT * FROM device_info WHERE id = 1').get();
  const files = db.prepare('SELECT * FROM storage_files ORDER BY size_mb DESC').all();
  res.json({ device, files });
});

app.put('/api/device', (req, res) => {
  const current = db.prepare('SELECT * FROM device_info WHERE id = 1').get() as any;
  const batteryLevel = Number.isFinite(Number(req.body?.battery_level))
    ? Math.min(100, Math.max(0, Math.round(Number(req.body.battery_level))))
    : current.battery_level;
  const batteryCharging = typeof req.body?.battery_charging === 'boolean' ? (req.body.battery_charging ? 1 : 0) : current.battery_charging;
  const deviceName = typeof req.body?.device_name === 'string' && req.body.device_name.trim()
    ? req.body.device_name.trim().slice(0, 80)
    : current.device_name;
  const ramTotal = Number.isFinite(Number(req.body?.ram_total_gb)) && Number(req.body.ram_total_gb) > 0
    ? Number(req.body.ram_total_gb)
    : current.ram_total_gb;

  db.prepare('UPDATE device_info SET device_name = ?, battery_level = ?, battery_charging = ?, ram_total_gb = ? WHERE id = 1').run(
    deviceName,
    batteryLevel,
    batteryCharging,
    ramTotal
  );
  res.json({ device: db.prepare('SELECT * FROM device_info WHERE id = 1').get() });
});

app.post('/api/device/optimize', (_req, res) => {
  const current = db.prepare('SELECT * FROM device_info WHERE id = 1').get() as any;
  const newRamUsed = Math.max(2.6, Number((current.ram_used_gb - 1.4).toFixed(1)));
  const newScore = Math.min(98, Math.max(current.performance_score, 94));
  const newTemp = Math.max(33.2, Number((current.cpu_temp_c - 1.9).toFixed(1)));
  db.prepare(
    `UPDATE device_info SET ram_used_gb = ?, performance_score = ?, cpu_temp_c = ?, last_optimized_at = datetime('now') WHERE id = 1`
  ).run(newRamUsed, newScore, newTemp);

  db.prepare(
    `INSERT INTO notifications (title, message, category, severity) VALUES (?, ?, 'Device', 'success')`
  ).run('Device Optimization Complete', `Freed background memory allocation; performance index rose to ${newScore}/100.`);

  res.json({ device: db.prepare('SELECT * FROM device_info WHERE id = 1').get() });
});

app.delete('/api/device/files/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid file ID' });
  const file = db.prepare('SELECT * FROM storage_files WHERE id = ?').get(id) as any;
  if (!file) return res.status(404).json({ error: 'File record not found' });

  db.prepare('DELETE FROM storage_files WHERE id = ?').run(id);
  const current = db.prepare('SELECT * FROM device_info WHERE id = 1').get() as any;
  const freedGb = file.size_mb / 1024;
  const newUsed = Math.max(20, Number((current.storage_used_gb - freedGb).toFixed(2)));
  db.prepare('UPDATE device_info SET storage_used_gb = ? WHERE id = 1').run(newUsed);

  res.json({
    deleted: true,
    freedMb: file.size_mb,
    device: db.prepare('SELECT * FROM device_info WHERE id = 1').get(),
  });
});

// ==========================================
// 5. SECURITY CENTER
// ==========================================
app.get('/api/security/overview', (_req, res) => {
  res.json(computeSecurityOverview());
});

app.post('/api/security/scan', (_req, res) => {
  const overview = computeSecurityOverview();
  db.prepare(
    `INSERT INTO notifications (title, message, category, severity) VALUES (?, ?, 'Security', ?)`
  ).run(
    'Full Security Audit Completed',
    `Current security score is ${overview.score}/100 with ${overview.openAlertsCount} open alerts.`,
    overview.score >= 80 ? 'success' : 'warning'
  );
  res.json({ scannedAt: new Date().toISOString(), ...overview });
});

app.put('/api/security/alerts/:id', (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status === 'resolved' ? 'resolved' : 'open';
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid alert ID' });
  db.prepare('UPDATE security_alerts SET status = ? WHERE id = ?').run(status, id);
  res.json(computeSecurityOverview());
});

app.delete('/api/security/alerts/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid alert ID' });
  db.prepare('DELETE FROM security_alerts WHERE id = ?').run(id);
  res.json(computeSecurityOverview());
});

// ==========================================
// 6. PRIVACY CENTER
// ==========================================
app.get('/api/privacy/permissions', (_req, res) => {
  const rows = db.prepare('SELECT * FROM app_permissions ORDER BY CASE risk_level WHEN "High" THEN 1 WHEN "Medium" THEN 2 ELSE 3 END').all() as any[];
  const items = rows.map((r) => ({
    ...r,
    permissions: (() => {
      try {
        return JSON.parse(r.permissions_json || '[]');
      } catch {
        return [];
      }
    })(),
    background_access: Boolean(r.background_access),
    tracking_blocked: Boolean(r.tracking_blocked),
  }));
  res.json({ items });
});

app.put('/api/privacy/permissions/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid permission ID' });
  const existing = db.prepare('SELECT * FROM app_permissions WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'App record not found' });

  const bg = typeof req.body?.background_access === 'boolean' ? (req.body.background_access ? 1 : 0) : existing.background_access;
  const blocked = typeof req.body?.tracking_blocked === 'boolean' ? (req.body.tracking_blocked ? 1 : 0) : existing.tracking_blocked;
  const newRisk = blocked === 1 && bg === 0 ? 'Low' : blocked === 1 || bg === 0 ? 'Medium' : existing.risk_level;

  db.prepare('UPDATE app_permissions SET background_access = ?, tracking_blocked = ?, risk_level = ? WHERE id = ?').run(bg, blocked, newRisk, id);
  const updated = db.prepare('SELECT * FROM app_permissions WHERE id = ?').get(id) as any;
  res.json({
    item: {
      ...updated,
      permissions: JSON.parse(updated.permissions_json || '[]'),
      background_access: Boolean(updated.background_access),
      tracking_blocked: Boolean(updated.tracking_blocked),
    },
  });
});

// ==========================================
// 7. DIGITAL WELLBEING
// ==========================================
app.get('/api/wellbeing/screen-time', (_req, res) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayApps = db.prepare('SELECT * FROM screen_time_records WHERE record_date = ? ORDER BY minutes DESC').all(todayIso);
  const weekly = db
    .prepare(
      `SELECT record_date, SUM(minutes) as total_minutes
       FROM screen_time_records
       GROUP BY record_date
       ORDER BY record_date DESC
       LIMIT 7`
    )
    .all()
    .reverse();
  const settings = getSettingsMap();

  res.json({
    todayApps,
    weekly,
    dailyGoalMinutes: Number(settings.daily_screen_limit_min || 240),
    breakReminderMinutes: Number(settings.break_reminder_interval_min || 45),
  });
});

app.post('/api/wellbeing/screen-time', (req, res) => {
  const appName = typeof req.body?.app_name === 'string' ? req.body.app_name.trim().slice(0, 60) : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 40) : 'Productivity';
  const minutes = Number(req.body?.minutes);
  const recordDate = new Date().toISOString().slice(0, 10);

  if (!appName || !Number.isFinite(minutes) || minutes <= 0 || minutes > 720) {
    return res.status(400).json({ error: 'Provide a valid app name and duration (1 to 720 minutes).' });
  }

  const info = db
    .prepare('INSERT INTO screen_time_records (app_name, category, minutes, record_date) VALUES (?, ?, ?, ?)')
    .run(appName, category, Math.round(minutes), recordDate);
  const created = db.prepare('SELECT * FROM screen_time_records WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ item: created });
});

app.delete('/api/wellbeing/screen-time/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
  db.prepare('DELETE FROM screen_time_records WHERE id = ?').run(id);
  res.json({ deleted: true, id });
});

// ==========================================
// 8. SMART AUTOMATION
// ==========================================
app.get('/api/automation/rules', (_req, res) => {
  const rows = db.prepare('SELECT * FROM automation_rules ORDER BY id ASC').all() as any[];
  res.json({ rules: rows.map((r) => ({ ...r, enabled: Boolean(r.enabled) })) });
});

app.post('/api/automation/rules', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 40) : 'Custom';
  const trigger = typeof req.body?.trigger_condition === 'string' ? req.body.trigger_condition.trim().slice(0, 160) : '';
  const action = typeof req.body?.action_summary === 'string' ? req.body.action_summary.trim().slice(0, 200) : '';

  if (!name || !trigger || !action) {
    return res.status(400).json({ error: 'Rule name, trigger condition, and action summary are required.' });
  }

  const info = db
    .prepare('INSERT INTO automation_rules (name, category, trigger_condition, action_summary, enabled, last_triggered) VALUES (?, ?, ?, ?, 1, ?)')
    .run(name, category, trigger, action, 'Active — awaiting trigger');
  const created = db.prepare('SELECT * FROM automation_rules WHERE id = ?').get(info.lastInsertRowid) as any;
  res.status(201).json({ rule: { ...created, enabled: Boolean(created.enabled) } });
});

app.put('/api/automation/rules/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid rule ID' });
  const existing = db.prepare('SELECT * FROM automation_rules WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Rule not found' });

  const enabled = typeof req.body?.enabled === 'boolean' ? (req.body.enabled ? 1 : 0) : existing.enabled;
  const lastTriggered = req.body?.run_now ? `Triggered ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : existing.last_triggered;
  db.prepare('UPDATE automation_rules SET enabled = ?, last_triggered = ? WHERE id = ?').run(enabled, lastTriggered, id);

  if (req.body?.run_now) {
    db.prepare('INSERT INTO notifications (title, message, category, severity) VALUES (?, ?, ?, ?)').run(
      `Automation Executed: ${existing.name}`,
      existing.action_summary,
      'Automation',
      'info'
    );
  }

  const updated = db.prepare('SELECT * FROM automation_rules WHERE id = ?').get(id) as any;
  res.json({ rule: { ...updated, enabled: Boolean(updated.enabled) } });
});

app.delete('/api/automation/rules/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid rule ID' });
  db.prepare('DELETE FROM automation_rules WHERE id = ?').run(id);
  res.json({ deleted: true, id });
});

// ==========================================
// 9. NOTIFICATIONS & SETTINGS
// ==========================================
app.get('/api/notifications', (_req, res) => {
  const items = db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 40').all() as any[];
  res.json({ items: items.map((n) => ({ ...n, is_read: Boolean(n.is_read) })) });
});

app.put('/api/notifications/:id/read', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  res.json({ updated: true });
});

app.put('/api/notifications/read-all', (_req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1').run();
  res.json({ updated: true });
});

app.delete('/api/notifications/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
  db.prepare('DELETE FROM notifications WHERE id = ?').run(id);
  res.json({ deleted: true });
});

app.get('/api/settings', (_req, res) => {
  const user = db.prepare('SELECT * FROM users LIMIT 1').get();
  res.json({ settings: getSettingsMap(), user });
});

app.put('/api/settings', (req, res) => {
  const updates = req.body?.settings;
  if (updates && typeof updates === 'object') {
    const upsert = db.prepare(
      `INSERT INTO user_settings (setting_key, setting_value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')`
    );
    const allowedKeys = new Set([
      'theme',
      'daily_step_goal',
      'daily_calorie_goal',
      'daily_screen_limit_min',
      'break_reminder_interval_min',
      'focus_schedule_start',
      'focus_schedule_end',
      'notify_security_alerts',
      'notify_spam_warnings',
      'notify_storage_warnings',
      'notify_health_nudges',
      'notify_break_reminders',
      'wearable_demo_mode',
      'ai_fallback_enabled',
    ]);
    for (const [k, v] of Object.entries(updates)) {
      if (allowedKeys.has(k)) {
        upsert.run(k, String(v).slice(0, 120));
      }
    }
  }
  if (req.body?.user && typeof req.body.user.name === 'string') {
    const cleanName = req.body.user.name.trim().slice(0, 80);
    const cleanDevice = typeof req.body.user.device_label === 'string' ? req.body.user.device_label.trim().slice(0, 100) : undefined;
    if (cleanName) {
      if (cleanDevice !== undefined) {
        db.prepare('UPDATE users SET name = ?, device_label = ? WHERE id = (SELECT id FROM users LIMIT 1)').run(cleanName, cleanDevice);
      } else {
        db.prepare('UPDATE users SET name = ? WHERE id = (SELECT id FROM users LIMIT 1)').run(cleanName);
      }
    }
  }
  res.json({ settings: getSettingsMap(), user: db.prepare('SELECT * FROM users LIMIT 1').get() });
});

// ==========================================
// 10. AI PERSONAL ASSISTANT
// ==========================================
app.get('/api/assistant/history', (_req, res) => {
  const messages = db.prepare('SELECT * FROM assistant_messages ORDER BY id ASC LIMIT 60').all();
  res.json({ messages });
});

app.post('/api/assistant/chat', async (req, res) => {
  const prompt = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!prompt || prompt.length > 2500) {
    return res.status(400).json({ error: 'Please enter a message between 1 and 2500 characters.' });
  }

  db.prepare('INSERT INTO assistant_messages (role, content, engine) VALUES (?, ?, ?)').run('user', prompt, 'user');
  const recent = db.prepare('SELECT role, content FROM assistant_messages ORDER BY id DESC LIMIT 8').all().reverse() as Array<{ role: string; content: string }>;
  const ctx = buildAssistantContext();
  const result = await generateAssistantResponse(prompt, ctx, recent);

  const info = db
    .prepare('INSERT INTO assistant_messages (role, content, engine) VALUES (?, ?, ?)')
    .run('assistant', result.reply, result.engine);
  const assistantMsg = db.prepare('SELECT * FROM assistant_messages WHERE id = ?').get(info.lastInsertRowid);

  res.status(201).json({
    message: assistantMsg,
    engine: result.engine,
    fallbackReason: result.fallbackReason,
  });
});

app.delete('/api/assistant/history', (_req, res) => {
  db.prepare('DELETE FROM assistant_messages').run();
  db.prepare(
    `INSERT INTO assistant_messages (role, content, engine) VALUES ('assistant', ?, 'system')`
  ).run('Conversation cleared. Ask me about your security posture, suspicious messages, daily health stats, device storage, or focus habits.');
  res.json({ cleared: true });
});

// ==========================================
// FRONTEND SERVING (VITE IN DEV / DIST IN PROD)
// ==========================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXA iManager AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

export type NavSection =
  | 'dashboard'
  | 'spam'
  | 'health'
  | 'device'
  | 'security'
  | 'assistant'
  | 'wellbeing'
  | 'automation'
  | 'privacy'
  | 'settings';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  plan: string;
  device_label: string;
}

export interface DeviceInfo {
  id: number;
  device_name: string;
  os_version: string;
  processor: string;
  storage_total_gb: number;
  storage_used_gb: number;
  ram_total_gb: number;
  ram_used_gb: number;
  battery_level: number;
  battery_charging: number;
  cpu_temp_c: number;
  performance_score: number;
  last_optimized_at: string;
}

export interface StorageFileItem {
  id: number;
  file_name: string;
  category: string;
  size_mb: number;
  location: string;
  recommendation: string;
  last_accessed: string;
}

export interface SpamScanRecord {
  id: number;
  scan_type: 'sms' | 'url';
  sender_or_source: string;
  content: string;
  spam_score: number;
  classification: 'Safe' | 'Suspicious' | 'Dangerous';
  explanation: string;
  indicators: string[];
  engine: string;
  created_at: string;
}

export interface HealthActivity {
  id: number;
  activity_date: string;
  steps: number;
  distance_km: number;
  calories_kcal: number;
  active_minutes: number;
  activity_type: string;
  source: string;
}

export interface HeartRateRecord {
  id: number;
  bpm: number;
  zone: string;
  source: string;
  measured_at: string;
}

export interface SecurityAlert {
  id: number;
  title: string;
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  category: string;
  description: string;
  recommendation: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export interface SecurityRecommendation {
  id: string;
  title: string;
  impact: string;
  module: NavSection;
  description: string;
}

export interface SecurityOverview {
  score: number;
  status: string;
  alerts: SecurityAlert[];
  openAlertsCount: number;
  highRiskAppsCount: number;
  dangerousScans: number;
  recommendations: SecurityRecommendation[];
}

export interface AppPermissionItem {
  id: number;
  app_name: string;
  package_id: string;
  category: string;
  permissions: string[];
  risk_level: 'Low' | 'Medium' | 'High';
  background_access: boolean;
  tracking_blocked: boolean;
  last_accessed: string;
}

export interface ScreenTimeRecord {
  id: number;
  app_name: string;
  category: string;
  minutes: number;
  record_date: string;
}

export interface AutomationRule {
  id: number;
  name: string;
  category: string;
  trigger_condition: string;
  action_summary: string;
  enabled: boolean;
  last_triggered: string | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  is_read: boolean;
  created_at: string;
}

export interface AssistantMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  engine: string;
  created_at: string;
}

export interface DashboardSummary {
  user: UserProfile;
  device: DeviceInfo;
  security: {
    score: number;
    status: string;
    openAlertsCount: number;
    highRiskAppsCount: number;
    dangerousScans: number;
  };
  healthHistory: HealthActivity[];
  latestHeartRate: HeartRateRecord | null;
  recentScans: SpamScanRecord[];
  unreadNotifications: number;
  todayScreenMinutes: number;
  automationActiveCount: number;
  settings: Record<string, string>;
}

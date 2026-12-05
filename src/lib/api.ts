async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getDashboardSummary: () => request<import('../types').DashboardSummary>('/api/dashboard/summary'),

  // Spam Shield
  getSpamHistory: () => request<{ items: import('../types').SpamScanRecord[] }>('/api/spam/history'),
  scanMessage: (payload: { sender: string; message: string }) =>
    request<{ item: import('../types').SpamScanRecord; fallbackReason?: string }>('/api/spam/scan-message', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  scanUrl: (payload: { url: string }) =>
    request<{ item: import('../types').SpamScanRecord; fallbackReason?: string }>('/api/spam/scan-url', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteSpamScan: (id: number) => request<{ deleted: boolean }>(`/api/spam/history/${id}`, { method: 'DELETE' }),

  // Health Monitor
  getHealthData: () =>
    request<{
      activities: import('../types').HealthActivity[];
      heartRates: import('../types').HeartRateRecord[];
      goals: { dailySteps: number; dailyCalories: number };
    }>('/api/health/activities'),
  logHealthActivity: (payload: {
    steps: number;
    distance_km?: number;
    calories_kcal?: number;
    active_minutes?: number;
    activity_type?: string;
    source?: string;
  }) =>
    request<{ item: import('../types').HealthActivity }>('/api/health/activities', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logHeartRate: (payload: { bpm: number; source: string }) =>
    request<{ item: import('../types').HeartRateRecord }>('/api/health/heart-rate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteHealthActivity: (id: number) => request<{ deleted: boolean }>(`/api/health/activities/${id}`, { method: 'DELETE' }),

  // Device Manager
  getDeviceInfo: () =>
    request<{ device: import('../types').DeviceInfo; files: import('../types').StorageFileItem[] }>('/api/device'),
  updateDeviceInfo: (
    payload: Omit<Partial<import('../types').DeviceInfo>, 'battery_charging'> & { battery_charging?: boolean }
  ) =>
    request<{ device: import('../types').DeviceInfo }>('/api/device', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  optimizeDevice: () => request<{ device: import('../types').DeviceInfo }>('/api/device/optimize', { method: 'POST' }),
  deleteStorageFile: (id: number) =>
    request<{ deleted: boolean; freedMb: number; device: import('../types').DeviceInfo }>(`/api/device/files/${id}`, {
      method: 'DELETE',
    }),

  // Security Center
  getSecurityOverview: () => request<import('../types').SecurityOverview>('/api/security/overview'),
  runSecurityScan: () => request<import('../types').SecurityOverview & { scannedAt: string }>('/api/security/scan', { method: 'POST' }),
  updateSecurityAlert: (id: number, status: 'open' | 'resolved') =>
    request<import('../types').SecurityOverview>(`/api/security/alerts/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  deleteSecurityAlert: (id: number) =>
    request<import('../types').SecurityOverview>(`/api/security/alerts/${id}`, { method: 'DELETE' }),

  // Privacy Center
  getPrivacyPermissions: () => request<{ items: import('../types').AppPermissionItem[] }>('/api/privacy/permissions'),
  updateAppPermission: (id: number, payload: { background_access?: boolean; tracking_blocked?: boolean }) =>
    request<{ item: import('../types').AppPermissionItem }>(`/api/privacy/permissions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Digital Wellbeing
  getWellbeing: () =>
    request<{
      todayApps: import('../types').ScreenTimeRecord[];
      weekly: Array<{ record_date: string; total_minutes: number }>;
      dailyGoalMinutes: number;
      breakReminderMinutes: number;
    }>('/api/wellbeing/screen-time'),
  logScreenTime: (payload: { app_name: string; category: string; minutes: number }) =>
    request<{ item: import('../types').ScreenTimeRecord }>('/api/wellbeing/screen-time', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteScreenTime: (id: number) => request<{ deleted: boolean }>(`/api/wellbeing/screen-time/${id}`, { method: 'DELETE' }),

  // Smart Automation
  getAutomationRules: () => request<{ rules: import('../types').AutomationRule[] }>('/api/automation/rules'),
  createAutomationRule: (payload: { name: string; category: string; trigger_condition: string; action_summary: string }) =>
    request<{ rule: import('../types').AutomationRule }>('/api/automation/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAutomationRule: (id: number, payload: { enabled?: boolean; run_now?: boolean }) =>
    request<{ rule: import('../types').AutomationRule }>(`/api/automation/rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAutomationRule: (id: number) => request<{ deleted: boolean }>(`/api/automation/rules/${id}`, { method: 'DELETE' }),

  // Notifications
  getNotifications: () => request<{ items: import('../types').NotificationItem[] }>('/api/notifications'),
  markNotificationRead: (id: number) => request<{ updated: boolean }>(`/api/notifications/${id}/read`, { method: 'PUT' }),
  markAllNotificationsRead: () => request<{ updated: boolean }>('/api/notifications/read-all', { method: 'PUT' }),
  deleteNotification: (id: number) => request<{ deleted: boolean }>(`/api/notifications/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request<{ settings: Record<string, string>; user: import('../types').UserProfile }>('/api/settings'),
  updateSettings: (payload: { settings?: Record<string, string>; user?: { name: string; device_label?: string } }) =>
    request<{ settings: Record<string, string>; user: import('../types').UserProfile }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // AI Assistant
  getAssistantHistory: () => request<{ messages: import('../types').AssistantMessage[] }>('/api/assistant/history'),
  sendAssistantMessage: (message: string) =>
    request<{ message: import('../types').AssistantMessage; engine: string; fallbackReason?: string }>('/api/assistant/chat', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  clearAssistantHistory: () => request<{ cleared: boolean }>('/api/assistant/history', { method: 'DELETE' }),
};

import { GoogleGenAI, Type } from '@google/genai';

export interface SpamAnalysisResult {
  spam_score: number;
  classification: 'Safe' | 'Suspicious' | 'Dangerous';
  explanation: string;
  indicators: string[];
  engine: 'gemini-ai' | 'rule-based-fallback';
  fallbackReason?: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Rule-based fallback classifier for SMS / messages (used transparently when AI API is unavailable)
export function analyzeMessageRuleBased(message: string, sender = ''): Omit<SpamAnalysisResult, 'engine' | 'fallbackReason'> {
  const text = message.toLowerCase();
  let score = 6;
  const indicators: string[] = [];

  const urgencyPatterns = [
    /urgent/i, /immediately/i, /suspended/i, /account.{0,15}(locked|closed|frozen|blocked)/i,
    /act now/i, /within 24 hours/i, /final notice/i, /expire(s|d)? today/i,
  ];
  const financialPatterns = [
    /verify your (identity|account|bank|card)/i, /confirm.{0,15}(password|pin|ssn|otp|card)/i,
    /wire transfer/i, /unusual (activity|login)/i, /tax refund/i, /irs/i, /crypto/i,
  ];
  const lurePatterns = [
    /congratulations/i, /you('ve| have) won/i, /claim your/i, /free gift/i, /voucher/i,
    /\$\d{3,}/, /lottery/i, /selected for a/i,
  ];
  const linkPattern = /(https?:\/\/[^\s]+|www\.[^\s]+|bit\.ly\/|tinyurl\.com\/|t\.co\/)/i;
  const suspiciousTld = /\.(xyz|top|tk|ml|ga|cf|gq|click|loan|work|buzz|vip)(\/|\b)/i;

  if (urgencyPatterns.some((p) => p.test(text))) {
    score += 28;
    indicators.push('High-pressure urgency or threat language');
  }
  if (financialPatterns.some((p) => p.test(text))) {
    score += 32;
    indicators.push('Requests sensitive financial or identity verification');
  }
  if (lurePatterns.some((p) => p.test(text))) {
    score += 24;
    indicators.push('Unsolicited prize, voucher, or financial lure');
  }
  if (linkPattern.test(message)) {
    score += 18;
    indicators.push('Contains clickable external or shortened URL');
  }
  if (suspiciousTld.test(message)) {
    score += 26;
    indicators.push('Uses high-risk or commonly abused top-level domain');
  }
  if (sender && /\d{8,}/.test(sender.replace(/\D/g, '')) && score > 30) {
    score += 8;
    indicators.push('Unverified numeric sender combined with risk signals');
  }

  score = Math.min(99, Math.max(3, score));
  let classification: 'Safe' | 'Suspicious' | 'Dangerous' = 'Safe';
  if (score >= 70) classification = 'Dangerous';
  else if (score >= 35) classification = 'Suspicious';

  if (indicators.length === 0) {
    indicators.push('No phishing links detected', 'Normal conversational phrasing');
  }

  const explanation =
    classification === 'Dangerous'
      ? `Rule-based security scan flagged strong phishing/scam patterns (${indicators.slice(0, 2).join('; ')}). Do not click embedded links or share credentials.`
      : classification === 'Suspicious'
      ? `Message exhibits moderate promotional or social-engineering traits (${indicators[0]}). Verify the sender independently before acting.`
      : 'Message appears benign with no detected phishing links, urgency manipulation, or credential-harvesting patterns.';

  return { spam_score: score, classification, explanation, indicators };
}

// Rule-based URL lexical scanner (strictly static analysis — zero outbound SSRF fetching)
export function analyzeUrlRuleBased(rawUrl: string): Omit<SpamAnalysisResult, 'engine' | 'fallbackReason'> {
  let score = 5;
  const indicators: string[] = [];
  const trimmed = rawUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL | null = null;
  try {
    parsed = new URL(normalized);
  } catch {
    return {
      spam_score: 78,
      classification: 'Dangerous',
      explanation: 'Malformed URL syntax often used to obfuscate destinations or trick URL parsers.',
      indicators: ['Malformed URL structure'],
    };
  }

  const host = parsed.hostname.toLowerCase();
  const full = parsed.href.toLowerCase();

  if (parsed.protocol === 'http:') {
    score += 18;
    indicators.push('Unencrypted HTTP protocol (no TLS)');
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    score += 36;
    indicators.push('Raw IP address used instead of a registered domain');
  }
  if (host.includes('xn--')) {
    score += 34;
    indicators.push('Punycode / internationalized domain (homoglyph risk)');
  }
  if (/\.(xyz|top|tk|ml|ga|cf|gq|click|loan|work|buzz|zip|mov|icu)$/i.test(host)) {
    score += 28;
    indicators.push('High-risk top-level domain frequently linked to phishing');
  }
  if (/(paypa1|app1e|amaz0n|g00gle|micr0soft|netf1ix|bank-verify|secure-login|account-update)/i.test(host)) {
    score += 42;
    indicators.push('Suspected brand impersonation or typosquatting in hostname');
  }
  if (host.split('.').length >= 4) {
    score += 16;
    indicators.push('Excessive subdomain nesting');
  }
  if (/(login|verify|confirm-card|wallet|password|auth|suspend|signin)/i.test(parsed.pathname + parsed.search)) {
    score += 20;
    indicators.push('Sensitive authentication or billing keywords in path');
  }
  if (full.includes('@')) {
    score += 35;
    indicators.push('Contains "@" authority redirect trick');
  }
  if (/(bit\.ly|tinyurl\.com|t\.co|rb\.gy|cutt\.ly)/i.test(host)) {
    score += 22;
    indicators.push('URL shortener hides true final destination');
  }

  score = Math.min(99, Math.max(4, score));
  let classification: 'Safe' | 'Suspicious' | 'Dangerous' = 'Safe';
  if (score >= 70) classification = 'Dangerous';
  else if (score >= 35) classification = 'Suspicious';

  if (indicators.length === 0) {
    indicators.push('Standard HTTPS domain structure', 'No typosquatting or credential trap signatures');
  }

  const explanation =
    classification === 'Dangerous'
      ? `Lexical URL inspection detected high-risk phishing indicators on host "${host}" (${indicators.slice(0, 2).join('; ')}). Avoid visiting this address.`
      : classification === 'Suspicious'
      ? `URL "${host}" shows cautionary characteristics (${indicators[0]}). Double-check the official domain before entering any information.`
      : `URL "${host}" uses clean domain formatting with no obvious phishing, typosquatting, or obfuscation signals.`;

  return { spam_score: score, classification, explanation, indicators };
}

export async function analyzeSmsWithAI(message: string, sender = ''): Promise<SpamAnalysisResult> {
  const ai = getGeminiClient();
  if (!ai) {
    const fallback = analyzeMessageRuleBased(message, sender);
    return {
      ...fallback,
      engine: 'rule-based-fallback',
      fallbackReason: 'GEMINI_API_KEY is not configured in server environment; used local rule-based detection.',
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this SMS/text message for spam, phishing, smishing, or scam risks.\nSender: ${sender || 'Unknown'}\nMessage: """${message}"""`,
      config: {
        systemInstruction:
          'You are a cybersecurity threat analyst for NEXA iManager AI. Evaluate SMS messages accurately. Classify as Safe (score 0-34), Suspicious (35-69), or Dangerous (70-100). Provide a clear 1-2 sentence explanation and 2-4 concise threat or safety indicators.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            spam_score: { type: Type.INTEGER, description: 'Spam/phishing probability from 0 to 100.' },
            classification: { type: Type.STRING, description: 'One of: Safe, Suspicious, Dangerous' },
            explanation: { type: Type.STRING, description: 'Clear plain-English explanation of the verdict.' },
            indicators: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Short key indicators supporting the verdict.',
            },
          },
          required: ['spam_score', 'classification', 'explanation', 'indicators'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const score = Math.min(100, Math.max(0, Number(parsed.spam_score) || 0));
    const classification: 'Safe' | 'Suspicious' | 'Dangerous' =
      parsed.classification === 'Dangerous' || parsed.classification === 'Suspicious' || parsed.classification === 'Safe'
        ? parsed.classification
        : score >= 70
        ? 'Dangerous'
        : score >= 35
        ? 'Suspicious'
        : 'Safe';

    return {
      spam_score: score,
      classification,
      explanation: String(parsed.explanation || 'AI analysis completed.'),
      indicators: Array.isArray(parsed.indicators) ? parsed.indicators.slice(0, 5).map(String) : [],
      engine: 'gemini-ai',
    };
  } catch (err: any) {
    const fallback = analyzeMessageRuleBased(message, sender);
    return {
      ...fallback,
      engine: 'rule-based-fallback',
      fallbackReason: `Gemini API unavailable (${err?.message || 'request failed'}); completed with local rule-based analysis.`,
    };
  }
}

export async function analyzeUrlWithAI(rawUrl: string): Promise<SpamAnalysisResult> {
  const ai = getGeminiClient();
  const lexical = analyzeUrlRuleBased(rawUrl);

  if (!ai) {
    return {
      ...lexical,
      engine: 'rule-based-fallback',
      fallbackReason: 'GEMINI_API_KEY is not configured in server environment; used local lexical URL scanner.',
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Evaluate this URL for phishing, typosquatting, malware distribution, or scam indicators (static analysis only, do not browse):\nURL: ${rawUrl}\nPreliminary lexical findings: ${lexical.indicators.join(', ')}`,
      config: {
        systemInstruction:
          'You are a cybersecurity URL threat analyst for NEXA iManager AI. Classify the URL as Safe (0-34), Suspicious (35-69), or Dangerous (70-100). Provide a concise 1-2 sentence explanation and 2-4 crisp indicators.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            spam_score: { type: Type.INTEGER },
            classification: { type: Type.STRING },
            explanation: { type: Type.STRING },
            indicators: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['spam_score', 'classification', 'explanation', 'indicators'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const score = Math.min(100, Math.max(0, Number(parsed.spam_score) || lexical.spam_score));
    const classification: 'Safe' | 'Suspicious' | 'Dangerous' =
      parsed.classification === 'Dangerous' || parsed.classification === 'Suspicious' || parsed.classification === 'Safe'
        ? parsed.classification
        : score >= 70
        ? 'Dangerous'
        : score >= 35
        ? 'Suspicious'
        : 'Safe';

    return {
      spam_score: score,
      classification,
      explanation: String(parsed.explanation || lexical.explanation),
      indicators: Array.isArray(parsed.indicators) && parsed.indicators.length > 0 ? parsed.indicators.slice(0, 5).map(String) : lexical.indicators,
      engine: 'gemini-ai',
    };
  } catch (err: any) {
    return {
      ...lexical,
      engine: 'rule-based-fallback',
      fallbackReason: `Gemini API unavailable (${err?.message || 'request failed'}); completed with local lexical URL scanner.`,
    };
  }
}

export interface AssistantReply {
  reply: string;
  engine: 'gemini-ai' | 'rule-based-fallback';
  fallbackReason?: string;
}

export async function generateAssistantResponse(
  prompt: string,
  appContext: Record<string, unknown>,
  recentHistory: Array<{ role: string; content: string }>
): Promise<AssistantReply> {
  const ai = getGeminiClient();

  if (!ai) {
    return {
      reply: buildRuleBasedAssistantReply(prompt, appContext),
      engine: 'rule-based-fallback',
      fallbackReason: 'GEMINI_API_KEY is not configured; answered using local data-aware assistant engine.',
    };
  }

  try {
    const conversationSummary = recentHistory
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'User' : 'NEXA AI'}: ${m.content}`)
      .join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Current NEXA iManager Live Telemetry (JSON):\n${JSON.stringify(appContext, null, 2)}\n\nRecent Conversation:\n${conversationSummary}\n\nUser Question: ${prompt}`,
      config: {
        systemInstruction:
          'You are the NEXA iManager AI Personal Assistant embedded inside a personal device-management platform. Answer clearly, concisely, and helpfully using the provided live telemetry (security score, open alerts, spam scan history, health activity, device storage/battery, screen time, and privacy permissions). Never invent fake medical diagnoses — explicitly remind users that simulated heart-rate values are demo data and real pulse readings require compatible wearable hardware. Keep answers actionable and easy to scan.',
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty response from Gemini');
    }
    return { reply: text, engine: 'gemini-ai' };
  } catch (err: any) {
    return {
      reply: buildRuleBasedAssistantReply(prompt, appContext),
      engine: 'rule-based-fallback',
      fallbackReason: `Gemini API unavailable (${err?.message || 'request failed'}); answered using local data-aware assistant engine.`,
    };
  }
}

function buildRuleBasedAssistantReply(prompt: string, ctx: Record<string, any>): string {
  const q = prompt.toLowerCase();

  if (q.includes('health') || q.includes('step') || q.includes('heart') || q.includes('calorie') || q.includes('walk')) {
    const today = ctx.healthToday || {};
    return `Here is your current Health Activity summary:\n\n• Today's Steps: ${(today.steps || 0).toLocaleString()} / ${(ctx.stepGoal || 10000).toLocaleString()} goal\n• Distance: ${today.distance_km || 0} km\n• Estimated Calories Burned: ${today.calories_kcal || 0} kcal\n• Latest Heart Rate Entry: ${ctx.latestBpm || 70} BPM (simulated demo data — pair a supported wearable for real physiological readings)\n\nTip: A brisk 15-minute walk adds roughly 1,500–1,800 steps toward your daily target.`;
  }

  if (q.includes('spam') || q.includes('sms') || q.includes('scam') || q.includes('phish') || q.includes('url') || q.includes('message')) {
    const stats = ctx.spamSummary || {};
    return `Spam Shield Summary:\n\n• Total Scans Recorded: ${stats.total || 0}\n• Dangerous Threats Flagged: ${stats.dangerous || 0}\n• Suspicious Messages: ${stats.suspicious || 0}\n\nBest practices for suspicious messages: never tap shortened or .xyz/.top verification links, check the sender against official channels, and paste any suspicious text or URL directly into the Spam Shield scanner.`;
  }

  if (q.includes('privacy') || q.includes('permission') || q.includes('security') || q.includes('score') || q.includes('alert')) {
    return `Security & Privacy Posture:\n\n• Current Security Score: ${ctx.securityScore ?? 82}/100\n• Open Security Alerts: ${ctx.openAlertsCount ?? 0}\n• High-Risk Permission Apps: ${ctx.highRiskAppsCount ?? 0}\n\nRecommended actions:\n1. Open Privacy Center and revoke background access or enable tracker blocking for high-risk apps.\n2. Resolve open alerts in Security Center.\n3. Disable auto-join on unencrypted public Wi-Fi networks.`;
  }

  if (q.includes('storage') || q.includes('battery') || q.includes('device') || q.includes('performance') || q.includes('ram')) {
    const dev = ctx.device || {};
    return `Device Performance Overview:\n\n• Storage Used: ${dev.storage_used_gb ?? 0} GB of ${dev.storage_total_gb ?? 256} GB\n• RAM Utilization: ${dev.ram_used_gb ?? 0} GB of ${dev.ram_total_gb ?? 12} GB\n• Battery Level: ${dev.battery_level ?? 78}% (${dev.battery_charging ? 'Charging' : 'On Battery'})\n• Cleanup Opportunity: ${ctx.reclaimableMb ?? 0} MB across cached & large files\n\nVisit Device Manager to clear unnecessary downloads and run one-tap optimization.`;
  }

  if (q.includes('screen') || q.includes('focus') || q.includes('wellbeing') || q.includes('productivity')) {
    return `Digital Wellbeing & Productivity Summary:\n\n• Today's Screen Time: ${ctx.todayScreenMinutes ?? 0} mins (Goal limit: ${ctx.screenLimitMinutes ?? 240} mins)\n• Break Reminder Interval: Every ${ctx.breakInterval ?? 45} minutes\n\nSuggestion: Start a 25-minute Focus Timer session in Digital Wellbeing and enable the Evening Focus schedule in Smart Automation to reduce late-night social media drift.`;
  }

  return `Here is a live snapshot of your NEXA iManager AI workspace:\n\n• Security Score: ${ctx.securityScore ?? 82}/100 (${ctx.openAlertsCount ?? 0} open alerts)\n• Spam Shield: ${ctx.spamSummary?.dangerous ?? 0} dangerous items flagged\n• Device Storage: ${ctx.device?.storage_used_gb ?? 174.6} GB / ${ctx.device?.storage_total_gb ?? 256} GB used\n• Today's Activity: ${(ctx.healthToday?.steps ?? 8640).toLocaleString()} steps\n• Screen Time Today: ${ctx.todayScreenMinutes ?? 312} mins\n\nAsk me specifically about your security alerts, suspicious SMS messages, health trends, storage cleanup, or focus habits for deeper guidance.`;
}

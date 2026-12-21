/**
 * Vercel Serverless Function: /api/ingest-url
 * Fetches public webpage content OR accepts uploaded document text (PDF/DOCX/TXT/HTML)
 * and extracts structured Cost-Saving Audit v2 Lookup Table program candidates
 * with deterministic eligibility_rules (using Gemini structured JSON extraction
 * when GEMINI_API_KEY is configured, with full deterministic rule-compiler fallback).
 */

import { compileRulesFromProgramText } from '../src/lib/auditScreeningEngine.js';

function cleanHtmlToStructuredText(html = '') {
  return String(html || '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, ' ')
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, ' ')
    .replace(/<\/(h[1-6]|p|li|tr|div|section|article|blockquote)>/gi, '\n')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<td[^>]*>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2)
    .join('\n');
}

async function extractProgramsWithGemini(cleanText, sourceLabel, apiKey) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const truncatedText = cleanText.slice(0, 26000);

  const prompt = `You are a structured program data engineer for 6th Sense Personal's Cost-Saving Audit screening engine (serving PA, WV, MD, and national US clients).
Extract every distinct discount, subsidy, carrier promotion, device buyout/trade-in subsidy, fintech/app referral bonus, student discount, first responder/military/nurse/teacher discount, or subscription bundle from the source text below.

Return ONLY valid JSON (no markdown code fences) as an array of program objects matching this exact schema:
[
  {
    "program_code": "UPPERCASE-SLUG",
    "pillar": "GOV_SUBSIDY | DEVICE_SUBSIDY | FINTECH_REFERRAL | STUDENT_DISCOUNT | FIRST_RESPONDER | BUNDLE | BILL_OPTIMIZATION",
    "name": "Full descriptive program name",
    "public_teaser_title": "Anonymized pre-sale teaser title WITHOUT naming the specific carrier/retailer brand (unless pillar is FINTECH_REFERRAL)",
    "provider": "lowercase_brand_slug (e.g. verizon, att, tmobile, sofi, cashapp, paypal, chime, venmo, instacart, uber, samsung_wallet, walmart, amazon, apple, federal_usac)",
    "value_bucket": "recurring_monthly | one_time_cash | hardware_subsidy",
    "calc_mode": "flat_monthly | per_line_monthly | percent_of_wireless_bill | bundle_overlap_delta | subscription_discount_delta | mvno_rate_delta | one_time_fixed | per_line_one_time",
    "amount": 25,
    "max_units": 1,
    "agreement_months": 0,
    "allowed_states": ["ALL"] or subset of ["PA", "WV", "MD"],
    "exclusivity_group": "NONE | PRIMARY_MOBILE_PLAN | DEVICE_UPGRADE_DEAL | LIFELINE_HOUSEHOLD | LOW_INCOME_ISP | APPLE_ECOSYSTEM_BUNDLE | DISNEY_STREAMING_BUNDLE | WALMART_PARAMOUNT_BUNDLE | PRIME_MEMBERSHIP_DISCOUNT | SPOTIFY_DISCOUNT | YOUTUBE_DISCOUNT | CELL_PROTECTION | REFERRAL_SOFI",
    "unlock_immediately": true ONLY if pillar is FINTECH_REFERRAL else false,
    "benefit_type": "Monthly Discount | Bill Credit | Cash Back / Rebate | Fee Waiver | Equipment Subsidy | Plan Optimization | One-Time Incentive",
    "benefit_amount": "Human display string e.g. $25 / mo or $100 Cash Bonus or 25% Off",
    "timeframe": "e.g. Ongoing Monthly, One-Time Incentive, 24-36 Month Service Agreement",
    "verification_channel": "e.g. ID.me, SheerID, USAC National Verifier, Referral Link, Carrier Port-In",
    "inclusion_criteria": "Clear 1-2 sentence summary of who qualifies",
    "tc_notes": "Key restrictions, lock-in months, direct deposit minimums, or verification caveats",
    "eligibility_rules": {
      "qualifying_assistance_any": [],
      "max_fpl_percent": null,
      "requires_student": false,
      "qualifying_affinities_any": [],
      "required_providers_any": [],
      "excluded_providers": [],
      "excluded_existing_fintechs": [],
      "requires_direct_deposit": false,
      "requires_device_balance": false,
      "requires_upgrade_intent": false,
      "requires_home_internet": false,
      "requires_carrier_insurance": false,
      "included_service_keys": [],
      "bundle_cost_monthly": null
    }
  }
]

Controlled tag values for eligibility_rules arrays:
- qualifying_assistance_any: "snap", "medicaid", "ssi", "wic", "pell_grant", "section_8", "liheap", "va_pension"
- qualifying_affinities_any: "first_responder", "nurse_physician", "military_veteran", "educator"
- required_providers_any / excluded_providers: "verizon", "att", "tmobile", "xfinity_spectrum", "cricket_metro_boost", "mint_visible_usmobile"
- excluded_existing_fintechs: "sofi", "cashapp", "paypal", "chime", "venmo", "instacart", "uber", "samsung_wallet"
- included_service_keys / required_subscriptions_any: "netflix", "hulu_disney", "max", "paramount_plus", "peacock", "youtube_premium", "spotify", "apple_music", "apple_tv", "amazon_prime", "walmart_plus", "icloud_plus", "google_one", "microsoft_365", "chatgpt_plus", "claude_pro"
(Omit empty arrays or null properties inside eligibility_rules.)

Source (${sourceLabel || 'Document / Webpage'}):
${truncatedText}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.15 },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini extraction HTTP ${res.status}`);
  }

  const data = await res.json();
  const rawOut = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('\n')
    .trim();
  const cleaned = rawOut
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed)) return [];

  return parsed.map((item, idx) => {
    // Strip empty arrays / false booleans / nulls so rule engine only enforces true rules
    const rawRules = item.eligibility_rules && typeof item.eligibility_rules === 'object'
      ? item.eligibility_rules
      : {};
    const cleanRules = {};
    for (const [k, v] of Object.entries(rawRules)) {
      if (v === null || v === undefined || v === false || v === '') continue;
      if (Array.isArray(v) && v.length === 0) continue;
      cleanRules[k] = v;
    }
    const base = {
      ...item,
      eligibility_rules: cleanRules,
      active: true,
    };
    const compiled = compileRulesFromProgramText(base);
    return {
      ...base,
      ...compiled,
      eligibility_rules: {
        ...compiled.eligibility_rules,
        ...cleanRules,
      },
      program_code:
        item.program_code ||
        `INGEST-${Date.now().toString(36).toUpperCase()}-${idx + 1}`,
    };
  });
}

function extractProgramsDeterministically(cleanText, sourceLabel = '') {
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3);

  const dollarRegex = /\$\s*(\d+(?:\.\d{2})?)\s*(?:\/|\s+per|\s+a)?\s*(mo|month|line|yr|year|bonus|credit|off)?/i;
  const percentRegex = /(\d{1,2}%\s*(?:off|discount|cashback|cash\s*back|savings))/i;

  const candidates = [];
  let block = [];

  const flush = (bLines) => {
    if (!bLines.length) return;
    const joined = bLines.join(' ');
    const dMatch = joined.match(dollarRegex);
    const pMatch = joined.match(percentRegex);

    if (
      dMatch ||
      pMatch ||
      /discount|subsidy|lifeline|liheap|referral|bonus|first\s*responder|student|bundle|trade-?in|payoff/i.test(
        joined
      )
    ) {
      const title =
        bLines.find((l) => l.length >= 8 && l.length <= 90 && !/^https?:/i.test(l)) ||
        bLines[0].slice(0, 80);
      const amountStr = dMatch ? dMatch[0] : pMatch ? pMatch[0] : '$15 / mo';
      const draft = {
        name: title.replace(/^[-•*#\d.)|]+\s*/, '').trim(),
        inclusion_criteria: joined.slice(0, 260),
        benefit_amount: amountStr,
        timeframe: /one-?time|bonus|instant/i.test(joined)
          ? 'One-Time Incentive'
          : /24\s*mo|36\s*mo/i.test(joined)
            ? '24–36 Month Service Agreement'
            : 'Ongoing Monthly',
        description: `${sourceLabel ? `[Source: ${sourceLabel}] ` : ''}${joined.slice(0, 220)}`,
        active: true,
      };
      const compiled = compileRulesFromProgramText(draft);
      candidates.push({ ...draft, ...compiled });
    }
  };

  for (const line of lines) {
    if (
      (/^[#*•-]/.test(line) || (line.length < 75 && /\b(discount|bonus|program|subsidy|offer|plan|bundle|credit)\b/i.test(line))) &&
      block.length >= 2
    ) {
      flush(block);
      block = [line];
    } else {
      block.push(line);
      if (block.length >= 7) {
        flush(block);
        block = [];
      }
    }
  }
  flush(block);

  const seen = new Set();
  return candidates.filter((c) => {
    const k = String(c.name || '').toLowerCase();
    if (!k || k.length < 4 || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const body =
    req.method === 'POST'
      ? typeof req.body === 'string'
        ? JSON.parse(req.body || '{}')
        : req.body || {}
      : {};

  const targetUrl = req.method === 'POST' ? body.url : req.query?.url;
  const rawTextInput = req.method === 'POST' ? body.rawText : '';
  const sourceName = body.sourceName || targetUrl || 'Document';

  if (!targetUrl && !rawTextInput) {
    return res
      .status(400)
      .json({ error: 'Provide either a web url or rawText document content to ingest.' });
  }

  try {
    let html = '';
    let cleanText = String(rawTextInput || '').trim();

    if (targetUrl && !cleanText) {
      const parsed = new URL(targetUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return res.status(400).json({ error: 'Invalid URL protocol' });
      }

      const response = await fetch(targetUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7',
        },
      });

      if (!response.ok) {
        return res
          .status(response.status)
          .json({ error: `Remote server responded with HTTP ${response.status}` });
      }

      html = await response.text();
      cleanText = cleanHtmlToStructuredText(html);
    } else if (cleanText && /<[a-z][\s\S]*>/i.test(cleanText)) {
      html = cleanText;
      cleanText = cleanHtmlToStructuredText(cleanText);
    }

    let programs = [];
    let extractionMode = 'deterministic-rule-compiler';
    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey && cleanText.length >= 25) {
      try {
        const aiPrograms = await extractProgramsWithGemini(cleanText, sourceName, apiKey);
        if (Array.isArray(aiPrograms) && aiPrograms.length > 0) {
          programs = aiPrograms;
          extractionMode = 'gemini-structured-schema';
        }
      } catch (aiErr) {
        console.warn('Gemini program ingestion fallback to deterministic compiler:', aiErr?.message);
      }
    }

    if (programs.length === 0 && cleanText.length > 0) {
      programs = extractProgramsDeterministically(cleanText, sourceName);
    }

    return res.status(200).json({
      url: targetUrl || '',
      sourceName,
      html: html || cleanText,
      cleanText: cleanText.slice(0, 15000),
      extractionMode,
      programs,
    });
  } catch (err) {
    return res
      .status(500)
      .json({ error: err.message || 'Failed to ingest and extract programs' });
  }
}

/**
 * auditSchema.js
 * 4-Step Rapid-Fire Adaptive Intake Definition (~60 seconds, zero typing)
 * & Unified Screening Wrapper (delegating directly to auditScreeningEngine.js).
 */

import {
  AUDIT_PILLARS,
  SUPPORTED_STATES,
  ASSISTANCE_TAGS,
  AFFINITY_TAGS,
  CARRIER_OPTIONS,
  WIRELESS_SPEND_BRACKETS,
  SUBSCRIPTION_CATALOG,
  REFERRAL_APP_CATALOG,
} from './auditCatalogSeed.js';
import { runAuditScreening } from './auditScreeningEngine.js';

export const AUDIT_CATEGORIES = AUDIT_PILLARS;

export const AUDIT_STEPS = [
  {
    id: 'location_and_eligibility',
    title: 'Household, State & Eligibility Badges',
    subtitle: 'Tap any regional, income, student, or first-responder discounts your household qualifies for (PA, WV, MD & Federal).',
    questions: [
      {
        id: 'state',
        type: 'pills',
        label: 'Where is your household located?',
        defaultValue: 'PA',
        options: SUPPORTED_STATES.map((s) => ({ label: s.label, value: s.code })),
      },
      {
        id: 'assistance_programs',
        type: 'multi-pills',
        label: 'Do you or anyone in your household participate in public assistance, or want to check low-income eligibility?',
        options: [
          ...ASSISTANCE_TAGS.map((a) => ({ label: a.label, value: a.key })),
          { label: 'Not Enrolled — Screen by Household Income', value: 'check_income' },
          { label: 'None of These', value: 'none' },
        ],
      },
      {
        id: 'income_fpl_branch',
        type: 'fpl-income-branch',
        showWhen: (answers) =>
          Array.isArray(answers.assistance_programs) &&
          answers.assistance_programs.includes('check_income'),
      },
      {
        id: 'affinity_badges',
        type: 'multi-cards',
        label: 'Do any student, first responder, healthcare, military, or educator discounts apply to your household?',
        options: [
          {
            label: 'College / University Student (.edu)',
            sublabel: 'Unlocks 50%+ off streaming, software & carrier student credits',
            value: 'student',
          },
          ...AFFINITY_TAGS.map((t) => ({
            label: t.label,
            sublabel:
              t.key === 'first_responder'
                ? 'Includes career & volunteer fire, EMS, police & 911 dispatch'
                : 'Verified via ID.me or organizational credentials',
            value: t.key,
          })),
          {
            label: 'None of These',
            sublabel: 'Continue with carrier, bundle & referral screening',
            value: 'none',
          },
        ],
      },
    ],
  },
  {
    id: 'wireless_devices_internet',
    title: 'Mobile Service, Devices & Home Internet',
    subtitle: 'Screen for same-tower rate cuts, carrier contract payoffs, device subsidies & broadband bundles.',
    questions: [
      {
        id: 'lines_count',
        type: 'stepper',
        label: 'How many mobile phone lines are on your account?',
        defaultValue: 1,
        min: 1,
        max: 10,
      },
      {
        id: 'device_ecosystem',
        type: 'pills',
        label: 'What kind of phones does your household primarily use?',
        defaultValue: 'samsung_android',
        options: [
          { label: 'Samsung / Android', value: 'samsung_android' },
          { label: 'iPhone / Apple Only', value: 'apple_only' },
          { label: 'Both (Android + iPhone)', value: 'mixed' },
        ],
      },
      {
        id: 'current_carrier',
        type: 'pills',
        label: 'Who is your current wireless carrier?',
        options: CARRIER_OPTIONS.map((c) => ({ label: c.label, value: c.key })),
      },
      {
        id: 'wireless_spend_bracket',
        type: 'pills',
        label: 'Roughly how much is your total monthly wireless bill?',
        options: WIRELESS_SPEND_BRACKETS.map((b) => ({ label: b.label, value: b.key })),
      },
      {
        id: 'device_status',
        type: 'cards',
        label: 'What is the current status of your phones?',
        options: [
          {
            label: 'Phones Are Paid Off / Owned Outright',
            sublabel: 'Free to unlock or move to lower-cost priority networks anytime',
            value: 'paid_off',
          },
          {
            label: 'Still Paying Monthly Device Installments on Carrier Bill',
            sublabel: 'Screen for up to $800/line carrier contract buyout reimbursements',
            value: 'owing_balance',
          },
          {
            label: 'Ready to Upgrade / Need New Smartphones Soon',
            sublabel: 'Screen for port-in hardware subsidies & 24–36 mo trade-in credits',
            value: 'want_upgrade',
          },
        ],
      },
      {
        id: 'device_payoff_bracket',
        type: 'pills',
        label: 'Approximately how much is still owed per financed phone?',
        showWhen: (answers) => answers.device_status === 'owing_balance',
        options: [
          { label: 'Under $250 / phone', value: 'under_250' },
          { label: '$250–$650 / phone', value: '250_to_650' },
          { label: '$650+ / phone', value: 'over_650' },
        ],
      },
      {
        id: 'accepts_service_agreement',
        type: 'pills',
        label: 'For new phone subsidies, are you open to a 24–36 month carrier bill-credit agreement?',
        showWhen: (answers) => answers.device_status === 'want_upgrade',
        defaultValue: true,
        options: [
          { label: 'Yes — Maximize Free/Subsidized Flagship Credits', value: true },
          { label: 'No — Keep Me Contract-Free / Prepaid Only', value: false },
        ],
      },
      {
        id: 'has_carrier_insurance',
        type: 'pills',
        label: 'Do you pay $12–$25/mo on your phone bill for carrier device protection/insurance?',
        options: [
          { label: 'Yes, Paying Monthly Phone Insurance', value: true },
          { label: 'No / Covered Elsewhere', value: false },
        ],
      },
      {
        id: 'has_home_internet',
        type: 'pills',
        label: 'Do you pay $50+/mo for separate Home Internet / Wi-Fi?',
        options: [
          { label: 'Yes ($50+/mo Home Internet)', value: true },
          { label: 'No / Already Subsidized', value: false },
        ],
      },
    ],
  },
  {
    id: 'subscriptions_and_bundles',
    title: 'Active Subscriptions & Bundle Overlaps',
    subtitle: 'Tap every streaming, music, retail, cloud, or AI subscription you currently pay for so we can calculate exact bundle savings.',
    questions: [
      {
        id: 'active_subscriptions',
        type: 'multi-pills',
        label: 'Which paid monthly/annual subscriptions are currently active in your household?',
        options: [
          ...SUBSCRIPTION_CATALOG.map((s) => ({
            label: `${s.label}`,
            value: s.key,
          })),
          { label: 'None / Free Tiers Only', value: 'none' },
        ],
      },
    ],
  },
  {
    id: 'fintech_referrals_and_autopay',
    title: 'Instant Referral Bonuses & Bill-Pay Perks',
    subtitle: 'Tap the apps you ALREADY use so we only unlock new-customer cash bonuses you can actually claim today.',
    questions: [
      {
        id: 'existing_fintechs',
        type: 'multi-pills',
        label: 'Which of these apps do you ALREADY have an account with? (Leave unchecked to unlock new-user referral bonuses!)',
        options: [
          ...REFERRAL_APP_CATALOG.map((a) => ({ label: a.label, value: a.key })),
          { label: 'I Do Not Use Any of These Yet', value: 'none' },
        ],
      },
      {
        id: 'has_direct_deposit',
        type: 'pills',
        label: 'Do you receive regular Direct Deposit ($200+/mo payroll, gig, or benefits) that could trigger $100–$300 bank bonuses?',
        options: [
          { label: 'Yes — Show High-Value Direct Deposit Bonuses', value: true },
          { label: 'No — Only Show No-Direct-Deposit Bonuses', value: false },
        ],
      },
      {
        id: 'bill_payment_method',
        type: 'cards',
        label: 'How do you currently pay your monthly wireless bill?',
        options: [
          {
            label: 'Standard Credit Card (No Carrier Autopay Discount)',
            sublabel: 'Missing $10/line monthly carrier autopay credit',
            value: 'card_missing_autopay',
          },
          {
            label: 'Bank Checking / Debit Card Autopay',
            sublabel: 'Getting autopay credit, screen for free cell protection & rewards',
            value: 'debit_ach_autopay',
          },
          {
            label: 'Cell-Protection Credit Card + Optimized Autopay',
            sublabel: 'Already capturing autopay discount and card device protection',
            value: 'cell_protection_card',
          },
          {
            label: 'Manual Monthly Payment / Unsure',
            sublabel: 'Screen for paperless + autopay bill reductions',
            value: 'manual_unsure',
          },
        ],
      },
    ],
  },
];

/**
 * Unified savings calculation returning dual-bucket results + matched programs
 * directly from the Lookup Table & Deterministic Screening Engine.
 */
export function calculateAuditSavings(answers = {}, programs = null) {
  return runAuditScreening(answers, programs);
}

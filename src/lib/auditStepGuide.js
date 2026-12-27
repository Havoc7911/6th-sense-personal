import { AUDIT_PILLARS } from './auditCatalogSeed.js';

function formatCarrierLabel(key) {
  if (!key) return 'your current carrier';
  return String(key).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function getDefaultPrepDocs(pillar, answers = {}) {
  const carrier = formatCarrierLabel(answers?.current_carrier);
  switch (pillar) {
    case 'GOV_SUBSIDY':
      return [
        'Recent benefit award letter (SNAP / Medicaid / SSI / WIC / Pell) or income proof',
        'Valid government-issued photo ID matching service address',
        'Most recent utility or wireless billing statement',
      ];
    case 'DEVICE_SUBSIDY':
      return [
        `Latest ${carrier} bill showing remaining device installment balance`,
        'Account number & Number Transfer PIN from current carrier',
        'IMEI(s) and confirmation of device unlock eligibility',
      ];
    case 'FINTECH_REFERRAL':
      return [
        'Valid government-issued photo ID for identity verification',
        'Active email address and mobile number for 2FA',
        'Qualifying bank account or debit card for initial funding / direct deposit',
      ];
    case 'STUDENT_DISCOUNT':
      return [
        'Active .edu email address or school enrollment portal login',
        'Current semester schedule, tuition receipt, or student ID card',
      ];
    case 'FIRST_RESPONDER':
      return [
        'Service badge, department ID, DD-214, nursing license, or school ID',
        'Existing ID.me or organizational email login (if already created)',
      ];
    case 'BUNDLE':
      return [
        'List of current streaming, cloud, and retail logins to consolidate',
        'Payment method used for each active monthly subscription',
      ];
    case 'BILL_OPTIMIZATION':
    default:
      return [
        `Most recent ${carrier} monthly billing statement`,
        'Account login or PIN to adjust plan, autopay, and protection add-ons',
        'Credit card with cell phone protection (if dropping carrier insurance)',
      ];
  }
}

function buildStep1Detail(prog, requiredDocs, answers) {
  const docList = requiredDocs.join('; ');
  switch (prog.pillar) {
    case 'GOV_SUBSIDY':
      return `Gather eligibility documents before starting the application: ${docList}. Confirm the name and service address match your household records exactly.`;
    case 'DEVICE_SUBSIDY':
      return `Collect current carrier details before porting or upgrading (${answers?.lines_count || 1} line${Number(answers?.lines_count || 1) === 1 ? '' : 's'}): ${docList}. Keep your old line active until the transfer completes.`;
    case 'FINTECH_REFERRAL':
      return `Have the following ready for quick sign-up: ${docList}. Do not reuse an account email that was previously registered with ${prog.provider || 'this app'}.`;
    case 'STUDENT_DISCOUNT':
      return `Prepare verification proof: ${docList}. Verify your enrollment status is current for the active term.`;
    case 'FIRST_RESPONDER':
      return `Gather credential verification items: ${docList}.`;
    case 'BUNDLE':
      return `Review your active memberships and logins: ${docList}. Note each renewal date so you avoid paying twice during the switch.`;
    case 'BILL_OPTIMIZATION':
    default:
      return `Pull your current account details: ${docList}. Check whether devices are paid off and unlocked before making plan changes.`;
  }
}

function buildStep2Detail(prog) {
  const channel = String(prog.verification_channel || '').trim();
  const reason = String(prog.matchReason || prog.inclusion_criteria || '').trim();
  const channelPart = channel
    ? `Complete eligibility verification through ${channel}.`
    : `Confirm eligibility directly on the ${prog.provider || prog.name} enrollment portal.`;
  return reason
    ? `${channelPart} Qualification basis: ${reason}.`
    : channelPart;
}

function buildStep3Detail(prog) {
  const providerLabel = prog.provider || prog.name || 'the provider';
  const parts = [`Enroll in ${prog.name} with ${providerLabel}.`];

  if (prog.referral_url) {
    parts.push(`Use the official link: ${prog.referral_url}.`);
  }
  if (prog.promo_code) {
    parts.push(`Apply promo/referral code "${prog.promo_code}" during checkout or signup.`);
  }
  if (Number(prog.agreement_months) > 0) {
    parts.push(`Review the ${prog.agreement_months}-month service agreement or bill-credit commitment before finalizing.`);
  }

  switch (prog.pillar) {
    case 'GOV_SUBSIDY':
      parts.push('Link your approved verification ID to your monthly account and submit enrollment.');
      break;
    case 'DEVICE_SUBSIDY':
      parts.push('Submit the port-in / upgrade order, keep the transfer PIN active until activation completes, and upload your final payoff invoice if claiming a buyout reimbursement.');
      break;
    case 'FINTECH_REFERRAL':
      parts.push('Complete any qualifying activity required for the bonus (such as a minimum transfer, card spend, or qualifying direct deposit).');
      break;
    case 'BUNDLE':
      parts.push('Activate the consolidated bundle tier first and verify every included service logs in cleanly.');
      break;
    case 'BILL_OPTIMIZATION':
      parts.push('Enable AutoPay / paperless billing (using the required payment method) and apply the optimized rate plan or credit card protection.');
      break;
    default:
      parts.push('Submit the enrollment form and save the confirmation email or reference number.');
      break;
  }

  return parts.join(' ');
}

function buildStep4Detail(prog) {
  const amt = prog.benefit_amount ? `${prog.benefit_amount}` : 'the expected discount/credit';
  const term = prog.timeframe ? ` (${prog.timeframe})` : '';
  const parts = [
    `Verify ${amt}${term} posts to your account or statement (note: some carrier/provider credits take 1–2 billing cycles).`,
  ];

  if (prog.pillar === 'BUNDLE' || prog.pillar === 'BILL_OPTIMIZATION') {
    parts.push('Cancel any duplicate standalone subscriptions or redundant carrier insurance once the new benefit is confirmed active.');
  } else if (prog.pillar === 'GOV_SUBSIDY') {
    parts.push('Calendar your annual recertification reminder so the monthly credit does not lapse.');
  } else if (prog.pillar === 'DEVICE_SUBSIDY') {
    parts.push('Confirm old carrier lines auto-cancelled after porting and save your final bill & reimbursement receipt.');
  } else {
    parts.push('Save the confirmation screenshot/receipt in your ticket files for tracking.');
  }

  if (prog.tc_notes) {
    parts.push(`Important term: ${prog.tc_notes}`);
  }

  return parts.join(' ');
}

export function buildBenefitStepByStepGuides(matchedPrograms = [], answers = {}) {
  const list = Array.isArray(matchedPrograms) ? matchedPrograms : [];
  return list.map((prog, idx) => {
    const code = String(prog.program_code || '').toUpperCase();
    const pillar = prog.pillar || 'BILL_OPTIMIZATION';
    const pillarLabel = AUDIT_PILLARS[pillar] || prog.category || 'Benefit';
    const explicitDocs = Array.isArray(prog.required_client_docs)
      ? prog.required_client_docs.filter(Boolean)
      : [];
    const requiredDocs =
      explicitDocs.length > 0 ? explicitDocs : getDefaultPrepDocs(pillar, answers);

    let customSteps = null;
    if (code === 'GOV-SOMERSET-LAPTOP') {
      customSteps = [
        {
          number: 1,
          title: 'Prepare Proof & Need Statement',
          detail: 'Gather Somerset County / PA residency proof, photo ID, low-income proof (SNAP, Medicaid, SSI, WIC, LIHEAP, or ≤200% FPL), and a short note describing your work, education, or healthcare online need.',
        },
        {
          number: 2,
          title: 'Contact Somerset County Library / SoCo Digital Navigators',
          detail: 'Call 814-445-5907 ext. 117, text 814-992-5770, or submit the online Application to Borrow at somersetcolibrary.org / soconavigators.org.',
        },
        {
          number: 3,
          title: 'Complete Digital Navigator Setup Session',
          detail: 'Meet with a Digital Navigator to confirm eligibility, review loan guidelines (up to 1 year or longer depending on availability), and also ask about permanent free refurbished desktops through Computer Reach.',
        },
        {
          number: 4,
          title: 'Pick Up Free HP Elite x360 830 Loaner Laptop',
          detail: 'Check out the configured 13.3" touchscreen HP Elite x360 830 (16GB RAM, 256GB SSD, Kubuntu Linux) and calendar renewal/check-in dates with the library.',
        },
      ];
    } else if (code === 'DEV-TOTAL-WIRELESS') {
      customSteps = [
        {
          number: 1,
          title: 'Pick a Free or Discounted Total Wireless Phone',
          detail: 'Choose an eligible model from the Total Wireless Current Deals table included in this report (note Online vs. In-Store Only offers and promo codes like UFC for the S25 FE).',
        },
        {
          number: 2,
          title: 'Gather Account #, Port-Out Transfer PIN & Photo ID',
          detail: 'Obtain your current carrier account number, generate a Number Transfer PIN (do NOT cancel your old line first), and have your government photo ID ready for verification.',
        },
        {
          number: 3,
          title: 'Complete Port-In & Required Upfront Plan',
          detail: 'Order online at totalwireless.com/m/deals (or visit a Total Wireless store for In-Store exclusives) and pay the required 2–3 month upfront plan (or Edge credit check for iPhone 17e).',
        },
        {
          number: 4,
          title: 'Activate & Track 60-Day Auto-Unlock',
          detail: 'Keep your old line active until porting completes, verify your promo price/credits on your first receipt, and note the phone auto-unlocks after 60 days of active Verizon-network service.',
        },
      ];
    } else if (code === 'XFIN-SUBSCRIBER-EXCL') {
      customSteps = [
        {
          number: 1,
          title: 'Confirm Qualifying Xfinity Internet Tier',
          detail: 'Sign into the Xfinity Account App and verify your active Xfinity Internet tier (free 1-year mobile line promos typically require 300 Mbps+ or qualifying tiers).',
        },
        {
          number: 2,
          title: 'Check Subscriber-Only Mobile Offers',
          detail: 'Open xfinity.com/learn/mobile while signed in to view the Free 1-Year Mobile Line, "On Us" flagship trade-in phones, or no-trade-in free 5G phone deals listed in this report.',
        },
        {
          number: 3,
          title: 'Enable Bank AutoPay & Paperless Billing',
          detail: 'Select AutoPay with a checking account and paperless billing during checkout—required for almost all Xfinity Mobile promotional bill credits.',
        },
        {
          number: 4,
          title: 'Port Your Number & Keep Internet Active',
          detail: 'Port your number over and confirm monthly promotional credits post within 1–2 billing cycles. Remember to keep Xfinity Internet active to preserve the mobile discounts.',
        },
      ];
    } else if (code === 'OPT-USMOBILE-FREE-MONTH') {
      customSteps = [
        {
          number: 1,
          title: 'Check Unlocked Phone & Gather Port Info',
          detail: 'Confirm your phone is SIM-unlocked (eSIM or physical SIM) and grab your current carrier Account # and Number Transfer PIN (cannot port from NumberBarn, Ooma, or TextNow).',
        },
        {
          number: 2,
          title: 'Start Trial at usmobile.com/get-started',
          detail: 'Visit https://www.usmobile.com/get-started, create a new US Mobile account (must be a new customer/number), and select the 30-Day Free Trial with Transfer My Number.',
        },
        {
          number: 3,
          title: 'Choose Warp (Verizon) or Dark Star (AT&T) & Add AutoPay Card',
          detail: 'Pick Warp or Dark Star for strong local coverage, enter a valid payment card ($0 charged for 30 days), keep AutoPay on, and activate via eSIM/pSIM.',
        },
        {
          number: 4,
          title: 'Set a Day-27 Reminder Before Day-31 Renewal',
          detail: 'Trial defaults to Unlimited Premium ($44/mo) on Day 31 — log into your US Mobile dashboard by Day 27 to switch to a lower plan (e.g., $25/mo Starter / $199/yr Annual) or turn off AutoPay.',
        },
      ];
    }

    return {
      id: prog.id || prog.program_code || `guide-${idx}`,
      index: idx + 1,
      programCode: prog.program_code || `BEN-${idx + 1}`,
      name: prog.name || 'Matched Benefit',
      provider: prog.provider || '',
      pillar,
      pillarLabel,
      benefitType: prog.benefit_type || 'Savings Benefit',
      benefitAmount: prog.benefit_amount || '',
      timeframe: prog.timeframe || 'Ongoing',
      verificationChannel: prog.verification_channel || `${prog.provider || 'Provider'} Portal`,
      requiredDocs,
      referralUrl: prog.referral_url || '',
      promoCode: prog.promo_code || '',
      tcNotes: prog.tc_notes || '',
      unlockImmediately: Boolean(prog.unlock_immediately),
      steps: customSteps || [
        {
          number: 1,
          title: 'Prepare Documents & Account Info',
          detail: buildStep1Detail(prog, requiredDocs, answers),
        },
        {
          number: 2,
          title: 'Verify Eligibility',
          detail: buildStep2Detail(prog),
        },
        {
          number: 3,
          title: 'Enroll, Port, or Claim Benefit',
          detail: buildStep3Detail(prog),
        },
        {
          number: 4,
          title: 'Confirm Credit & Eliminate Overlap',
          detail: buildStep4Detail(prog),
        },
      ],
    };
  });
}

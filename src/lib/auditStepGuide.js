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
    const pillar = prog.pillar || 'BILL_OPTIMIZATION';
    const pillarLabel = AUDIT_PILLARS[pillar] || prog.category || 'Benefit';
    const explicitDocs = Array.isArray(prog.required_client_docs)
      ? prog.required_client_docs.filter(Boolean)
      : [];
    const requiredDocs =
      explicitDocs.length > 0 ? explicitDocs : getDefaultPrepDocs(pillar, answers);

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
      steps: [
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

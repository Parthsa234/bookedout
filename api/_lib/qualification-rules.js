/**
 * Configurable Qualification Rules Module (Server-side only)
 *
 * IMPORTANT:
 * Final production qualification thresholds have NOT yet been approved by the business.
 * Do NOT invent arbitrary rejection thresholds here.
 *
 * How to configure approved rules later (without rewriting the app):
 *   Option 1: Set the QUALIFICATION_RULES_JSON environment variable in Vercel, e.g.:
 *     {"rulesApprovalStatus":"approved","excludedMonthlyTiers":["0–10"],"excludedBusinessTypes":[]}
 *   Option 2: Update DEFAULT_QUALIFICATION_RULES below and mark rulesApprovalStatus as "approved".
 */

const ALLOWED_BUSINESS_TYPES = [
  "Plumbing",
  "HVAC / Air Conditioning",
  "Roofing",
  "Electrical",
  "Cleaning",
  "Landscaping",
  "Pest Control",
  "Other Home Services",
];

const ALLOWED_MONTHLY_APPOINTMENT_TIERS = [
  "0–10",
  "10–30",
  "30–50",
  "50–100",
  "100+",
];

const ALLOWED_PRIMARY_GOALS = [
  "Generate more qualified enquiries",
  "Get more booked jobs",
  "Build a consistent flow of new customers",
  "Automate lead follow-ups",
  "Improve conversion from enquiries to customers",
];

const DEFAULT_QUALIFICATION_RULES = {
  // Flag indicating whether business leadership has signed off on production thresholds.
  rulesApprovalStatus: "pending_business_approval",
  approvalNote:
    "Production qualification thresholds still require business approval. No arbitrary industry, location, or appointment-volume rejections are active.",

  // Configurable exclusion/threshold hooks (empty by default until business approves rules):
  allowedBusinessTypes: ALLOWED_BUSINESS_TYPES,
  excludedBusinessTypes: [],
  excludedServiceAreas: [],
  excludedMonthlyTiers: [],
  excludedGoals: [],

  // Optional minimum appointment tier index into ALLOWED_MONTHLY_APPOINTMENT_TIERS (null = disabled)
  minMonthlyTierIndex: null,

  // Optional custom predicates (can be added when business defines custom rules)
  requireAustralianServiceArea: false,
};

const KNOWN_AU_REGIONS = [
  "sydney",
  "melbourne",
  "brisbane",
  "perth",
  "adelaide",
  "canberra",
  "gold coast",
  "australia",
  "nsw",
  "vic",
  "qld",
  "wa",
  "sa",
  "tas",
  "act",
  "nt",
  "newcastle",
  "wollongong",
  "sunshine coast",
  "geelong",
  "hobart",
  "darwin",
  "townsville",
  "cairns",
  "toowoomba",
  "ballarat",
  "bendigo",
];

function loadQualificationRules(overrideConfig) {
  let envConfig = {};
  if (process.env.QUALIFICATION_RULES_JSON) {
    try {
      const parsed = JSON.parse(process.env.QUALIFICATION_RULES_JSON);
      if (parsed && typeof parsed === "object") {
        envConfig = parsed;
      }
    } catch {
      // Ignore malformed env override and fall back safely to defaults
    }
  }
  return {
    ...DEFAULT_QUALIFICATION_RULES,
    ...envConfig,
    ...(overrideConfig && typeof overrideConfig === "object" ? overrideConfig : {}),
  };
}

/**
 * Evaluates a validated lead against the configured qualification rules.
 * Never invents arbitrary rejections when thresholds are not configured.
 */
function evaluateLeadQualification(lead, overrideConfig) {
  const rules = loadQualificationRules(overrideConfig);
  const matchedRules = [];

  const businessType = String(lead.business_type || "").trim();
  const serviceArea = String(lead.service_area || "").trim();
  const monthlyAppointments = String(lead.monthly_appointments || "").trim();
  const primaryGoals = (Array.isArray(lead.primary_goals) && lead.primary_goals.length
    ? lead.primary_goals
    : [lead.primary_goal]
  ).map((g) => String(g || "").trim()).filter(Boolean);

  // Structural check against supported options
  if (
    Array.isArray(rules.allowedBusinessTypes) &&
    rules.allowedBusinessTypes.length > 0 &&
    !rules.allowedBusinessTypes.includes(businessType)
  ) {
    matchedRules.push("unsupported_business_type");
    return {
      qualified: false,
      qualification_status: "not_qualified",
      qualification_reason: "Business type is outside our supported home service categories.",
      rulesApprovalStatus: rules.rulesApprovalStatus,
      approvalNote: rules.approvalNote,
      matchedRules,
    };
  }

  if (
    Array.isArray(rules.excludedBusinessTypes) &&
    rules.excludedBusinessTypes.some((t) => t.toLowerCase() === businessType.toLowerCase())
  ) {
    matchedRules.push("excluded_business_type");
    return {
      qualified: false,
      qualification_status: "not_qualified",
      qualification_reason: `Currently not onboarding ${businessType} businesses under active capacity rules.`,
      rulesApprovalStatus: rules.rulesApprovalStatus,
      approvalNote: rules.approvalNote,
      matchedRules,
    };
  }

  if (
    Array.isArray(rules.excludedServiceAreas) &&
    rules.excludedServiceAreas.some((area) => serviceArea.toLowerCase().includes(area.toLowerCase()))
  ) {
    matchedRules.push("excluded_service_area");
    return {
      qualified: false,
      qualification_status: "not_qualified",
      qualification_reason: `Service area (${serviceArea}) is currently outside our active coverage rules.`,
      rulesApprovalStatus: rules.rulesApprovalStatus,
      approvalNote: rules.approvalNote,
      matchedRules,
    };
  }

  if (rules.requireAustralianServiceArea) {
    const lowerArea = serviceArea.toLowerCase();
    const matchesAu = KNOWN_AU_REGIONS.some((region) => lowerArea.includes(region));
    if (!matchesAu) {
      matchedRules.push("non_australian_service_area");
      return {
        qualified: false,
        qualification_status: "not_qualified",
        qualification_reason: "Offer is currently restricted to Australian service areas.",
        rulesApprovalStatus: rules.rulesApprovalStatus,
        approvalNote: rules.approvalNote,
        matchedRules,
      };
    }
  }

  if (
    Array.isArray(rules.excludedMonthlyTiers) &&
    rules.excludedMonthlyTiers.includes(monthlyAppointments)
  ) {
    matchedRules.push("excluded_monthly_tier");
    return {
      qualified: false,
      qualification_status: "not_qualified",
      qualification_reason: `Current monthly job volume (${monthlyAppointments}) does not match configured criteria.`,
      rulesApprovalStatus: rules.rulesApprovalStatus,
      approvalNote: rules.approvalNote,
      matchedRules,
    };
  }

  if (
    typeof rules.minMonthlyTierIndex === "number" &&
    Number.isInteger(rules.minMonthlyTierIndex)
  ) {
    const tierIndex = ALLOWED_MONTHLY_APPOINTMENT_TIERS.indexOf(monthlyAppointments);
    if (tierIndex === -1 || tierIndex < rules.minMonthlyTierIndex) {
      matchedRules.push("below_min_monthly_tier");
      return {
        qualified: false,
        qualification_status: "not_qualified",
        qualification_reason: "Monthly appointment volume is below the configured threshold.",
        rulesApprovalStatus: rules.rulesApprovalStatus,
        approvalNote: rules.approvalNote,
        matchedRules,
      };
    }
  }

  if (
    Array.isArray(rules.excludedGoals) &&
    rules.excludedGoals.length > 0 &&
    primaryGoals.length > 0 &&
    // Multi-select: only exclude when EVERY selected goal is excluded.
    primaryGoals.every((pg) => rules.excludedGoals.some((g) => g.toLowerCase() === pg.toLowerCase()))
  ) {
    matchedRules.push("excluded_goal");
    return {
      qualified: false,
      qualification_status: "not_qualified",
      qualification_reason: "Primary business goal is outside our current service scope.",
      rulesApprovalStatus: rules.rulesApprovalStatus,
      approvalNote: rules.approvalNote,
      matchedRules,
    };
  }

  matchedRules.push(
    rules.rulesApprovalStatus === "approved"
      ? "approved_rules_passed"
      : "eligible_pending_final_threshold_approval"
  );

  return {
    qualified: true,
    qualification_status: "qualified",
    qualification_reason:
      rules.rulesApprovalStatus === "approved"
        ? "Meets configured qualification criteria."
        : "Eligible home service enquiry (production rejection thresholds pending business approval).",
    rulesApprovalStatus: rules.rulesApprovalStatus,
    approvalNote: rules.approvalNote,
    matchedRules,
  };
}

module.exports = {
  ALLOWED_BUSINESS_TYPES,
  ALLOWED_MONTHLY_APPOINTMENT_TIERS,
  ALLOWED_PRIMARY_GOALS,
  DEFAULT_QUALIFICATION_RULES,
  loadQualificationRules,
  evaluateLeadQualification,
};

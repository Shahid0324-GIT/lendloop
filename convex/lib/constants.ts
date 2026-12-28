export const TOOL_CATEGORIES = [
  "power-tools",
  "garden",
  "kitchen",
  "camping",
  "hand-tools",
  "cleaning",
  "other",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  "power-tools": "Power Tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  "hand-tools": "Hand Tools",
  cleaning: "Cleaning",
  other: "Other",
};

export const TOOL_CONDITIONS = ["new", "like-new", "good", "fair"] as const;

export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export const CONDITION_LABELS: Record<ToolCondition, string> = {
  new: "New",
  "like-new": "Like New",
  good: "Good",
  fair: "Fair",
};

export const LOAN_STATUSES = [
  "pending",
  "approved",
  "declined",
  "returned",
] as const;

export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const LOAN_STATUS_LABELS: Record<LoanStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  returned: "Returned",
};

export const LIMITS = {
  toolNameMin: 2,
  toolNameMax: 80,
  toolDescriptionMin: 5,
  toolDescriptionMax: 500,
  maxLoanDays: 90,
  maxWebhookAttempts: 3,
} as const;

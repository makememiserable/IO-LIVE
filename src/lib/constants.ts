export const ROLES = ["TRAINEE", "CONTROLLER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const LOCALES = ["en", "zh-TW"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export const PERSONA_KINDS = [
  "OFFICIAL",
  "MEDIA",
  "JOURNALIST",
  "CITIZEN",
  "INFLUENCER",
  "NGO",
  "RUMOR",
  "ADVERSARY",
] as const;

export const CHANNELS = ["FEED", "EMAIL", "PRESS", "SITREP"] as const;
export type Channel = (typeof CHANNELS)[number];

export const HAZARDS = ["TYPHOON", "EARTHQUAKE", "FLOOD", "LANDSLIDE", "COMPOUND"] as const;

export const EXERCISE_STATUSES = ["PLANNED", "RUNNING", "PAUSED", "ENDED"] as const;

/** Home route for each role. */
export const ROLE_HOME: Record<Role, string> = {
  TRAINEE: "/trainee",
  CONTROLLER: "/control",
  ADMIN: "/admin",
};

// ---------------------------------------------------------------- mis/disinformation

/** MIS: false but shared in good faith. DIS: false and spread on purpose. MAL: true but used to cause harm. */
export const INFO_TYPES = ["MIS", "DIS", "MAL"] as const;
export type InfoType = (typeof INFO_TYPES)[number];

export const TECHNIQUES = ["FABRICATED", "MANIPULATED", "OUT_OF_CONTEXT", "IMPERSONATION", "SCAM", "CONSPIRACY", "MISLEADING", "HARASSMENT"] as const;
export type Technique = (typeof TECHNIQUES)[number];

/** How fast a false post spreads on its own. */
export const AMPLIFY_LEVELS = ["NONE", "LOW", "MEDIUM", "HIGH", "VIRAL"] as const;
export type AmplifyLevel = (typeof AMPLIFY_LEVELS)[number];

export const LABEL_REASONS = ["FALSE", "MANIPULATED", "CONTEXT", "IMPERSONATION", "SCAM"] as const;
export type LabelReason = (typeof LABEL_REASONS)[number];
export const PLATFORM_LABELS = ["NONE", "LABELLED", "REMOVED"] as const;

export const REPORT_REASONS = ["FALSE", "MANIPULATED", "CONTEXT", "IMPERSONATION", "SCAM", "HARASSMENT"] as const;

export const VERDICTS = ["FALSE", "MISLEADING", "UNVERIFIED", "ACCURATE"] as const;
export const LEVELS = ["LOW", "MEDIUM", "HIGH"] as const;
export const RESPONSE_ACTIONS = ["MONITOR", "COUNTER_POST", "CONTEXT_NOTE", "REPORT", "ALERT_PARTNERS", "PREBUNK", "NO_ACTION"] as const;
export const CHECK_KINDS = ["ACCOUNT", "REVERSE", "METADATA", "FORENSIC"] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

/** Upload limits for white cell media. */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const MAX_MEDIA_PER_POST = 4;

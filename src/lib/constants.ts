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

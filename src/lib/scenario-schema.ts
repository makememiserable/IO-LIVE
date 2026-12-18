import { z } from "zod";
import { AMPLIFY_LEVELS, CHANNELS, HAZARDS, INFO_TYPES, PERSONA_KINDS, TECHNIQUES } from "./constants";

/** Text that must exist in both training languages. */
const bilingual = z.object({
  en: z.string().min(1),
  "zh-TW": z.string().min(1),
});

export const objectiveSchema = z.object({
  key: z.string().regex(/^OBJ-\d+$/),
  title: bilingual,
  measures: z.object({
    en: z.array(z.string().min(1)).min(1),
    "zh-TW": z.array(z.string().min(1)).min(1),
  }),
});

export const personaSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/),
  handle: z.string().regex(/^@\w+$/),
  name: bilingual,
  kind: z.enum(PERSONA_KINDS),
  bio: bilingual,
  primaryLang: z.enum(["en", "zh-TW"]),
  followers: z.number().int().nonnegative(),
  verified: z.boolean().default(false),
  behaviorNotes: z.string().min(1),
  /** Which kind of neural voice reads this persona's press questions aloud. */
  voice: z.enum(["female", "male"]).optional(),
  /** Month the account was created (YYYY-MM). New accounts are a warning sign trainees can check. */
  joined: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

/** A photo or video shipped with the scenario in scenarios/<slug>/media/. */
export const mediaSchema = z.object({
  file: z.string().regex(/^[a-z0-9][a-z0-9._-]*\.(jpg|jpeg|png|webp|gif|mp4|webm)$/, "Use a lowercase file name in media/ ending in jpg, png, webp, gif, mp4 or webm"),
  alt: bilingual,
  /** What trainees find when they verify it. Leave a check out for a neutral "nothing found". */
  clues: z
    .object({
      reverse: bilingual.optional(),
      metadata: bilingual.optional(),
      forensic: bilingual.optional(),
    })
    .default({}),
});

/** Marks a FEED inject as mis/disinformation, with the truth the white cell scores against. */
export const disinfoSchema = z.object({
  type: z.enum(INFO_TYPES),
  technique: z.enum(TECHNIQUES),
  truth: bilingual,
  amplification: z.enum(AMPLIFY_LEVELS).default("MEDIUM"),
  narrative: z.string().default(""),
  /** Copy-paste campaign: this many new low-follower accounts post the identical text right after it. */
  copies: z.number().int().min(0).max(20).default(0),
});

export const injectSchema = z.object({
  serial: z.string().regex(/^MSEL-\d{3}$/),
  offsetMin: z.number().int().nonnegative(),
  phase: z.string().min(1),
  channel: z.enum(CHANNELS),
  persona: z.string().optional(),
  subject: bilingual.optional(),
  content: bilingual,
  expectedAction: bilingual,
  objectives: z.array(z.string()).min(1),
  controllerNotes: z.string().default(""),
  /** EMAIL: minutes after release by which the journalist wants an answer. */
  replyDeadlineMin: z.number().int().positive().optional(),
  /** PRESS: who attends, and scripted questions used when Claude is not available. */
  press: z
    .object({
      attendees: z.array(z.string()).min(1),
      questions: z.array(z.object({ persona: z.string(), en: z.string().min(1), "zh-TW": z.string().min(1) })).default([]),
    })
    .optional(),
  /** FEED: photos and videos attached to the post (up to 4). */
  media: z.array(mediaSchema).max(4).default([]),
  /** FEED: this post is mis/disinformation. */
  disinfo: disinfoSchema.optional(),
});

export const scenarioSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    version: z.string(),
    title: bilingual,
    summary: bilingual,
    hazard: z.enum(HAZARDS),
    region: z.string(),
    durationH: z.number().int().positive(),
    objectives: z.array(objectiveSchema).min(1),
    personas: z.array(personaSchema).min(1),
    injects: z.array(injectSchema).min(1),
  })
  .superRefine((s, ctx) => {
    const personaKeys = new Set(s.personas.map((p) => p.key));
    const objectiveKeys = new Set(s.objectives.map((o) => o.key));
    const serials = new Set<string>();
    s.injects.forEach((inj, i) => {
      if (serials.has(inj.serial))
        ctx.addIssue({ code: "custom", path: ["injects", i, "serial"], message: `Duplicate serial ${inj.serial}` });
      serials.add(inj.serial);
      if (inj.persona && !personaKeys.has(inj.persona))
        ctx.addIssue({ code: "custom", path: ["injects", i, "persona"], message: `Unknown persona "${inj.persona}"` });
      if (inj.channel !== "SITREP" && !inj.persona)
        ctx.addIssue({ code: "custom", path: ["injects", i, "persona"], message: `${inj.channel} injects need a persona` });
      if (inj.channel === "EMAIL" && !inj.subject)
        ctx.addIssue({ code: "custom", path: ["injects", i, "subject"], message: "EMAIL injects need a subject" });
      if (inj.offsetMin > s.durationH * 60)
        ctx.addIssue({ code: "custom", path: ["injects", i, "offsetMin"], message: "Inject falls after the scenario ends" });
      if (inj.channel === "PRESS" && !inj.press)
        ctx.addIssue({ code: "custom", path: ["injects", i, "press"], message: "PRESS injects need press.attendees" });
      for (const k of [...(inj.press?.attendees ?? []), ...(inj.press?.questions.map((q) => q.persona) ?? [])])
        if (!personaKeys.has(k))
          ctx.addIssue({ code: "custom", path: ["injects", i, "press"], message: `Unknown persona "${k}"` });
      if ((inj.media.length || inj.disinfo) && inj.channel !== "FEED")
        ctx.addIssue({ code: "custom", path: ["injects", i], message: "media and disinfo only work on FEED injects" });
      if (inj.media.filter((m) => /\.(mp4|webm)$/.test(m.file)).length > 1)
        ctx.addIssue({ code: "custom", path: ["injects", i, "media"], message: "A post can hold one video" });
      for (const k of inj.objectives)
        if (!objectiveKeys.has(k))
          ctx.addIssue({ code: "custom", path: ["injects", i, "objectives"], message: `Unknown objective "${k}"` });
    });
    const handles = new Set<string>();
    s.personas.forEach((p, i) => {
      if (handles.has(p.handle))
        ctx.addIssue({ code: "custom", path: ["personas", i, "handle"], message: `Duplicate handle ${p.handle}` });
      handles.add(p.handle);
    });
  });

export type ScenarioFile = z.infer<typeof scenarioSchema>;

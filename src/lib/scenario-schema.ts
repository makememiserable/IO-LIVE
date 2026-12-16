import { z } from "zod";
import { CHANNELS, HAZARDS, PERSONA_KINDS } from "./constants";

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

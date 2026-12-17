import { db } from "./db";
import { scenarioClock, tick } from "./exercise";
import type { Session } from "./session";

export type MediaPersona = { id: string; key: string; nameEn: string; nameZh: string; handle: string; kind: string; primaryLang: string; voice: string | null };

export type InboxMessage = {
  id: string;
  direction: "IN" | "OUT";
  source: string;
  status: string;
  writtenBy: string | null;
  lang: string;
  body: string;
  bodyAlt: string | null;
  scenarioMin: number;
};

export type InboxThread = {
  id: string;
  persona: MediaPersona;
  subjectEn: string;
  subjectZh: string;
  deadlineMin: number | null;
  unread: boolean;
  answered: boolean; // the team's message is the latest sent one
  answeredInTime: boolean | null; // first team reply vs deadline
  lastMin: number;
  messages: InboxMessage[];
  injectSerial: string | null; // white cell only
};

export type PressTurnView = {
  id: string;
  role: "JOURNALIST" | "SPOKESPERSON" | "MODERATOR";
  status: string;
  source: string;
  persona: MediaPersona | null;
  writtenBy: string | null;
  lang: string;
  text: string;
  textAlt: string | null;
  scenarioMin: number;
};

export type PressSessionView = {
  id: string;
  status: "OPEN" | "LIVE" | "CLOSED";
  titleEn: string;
  titleZh: string;
  briefEn: string;
  briefZh: string;
  attendees: MediaPersona[];
  maxQuestions: number;
  questionsAsked: number;
  turns: PressTurnView[];
};

export type MediaState = {
  exercise: { id: string; status: string; clock: number; speed: number; journalistMode: string; teamHandle: string; teamName: string; teamNameZh: string };
  threads: InboxThread[];
  press: PressSessionView[];
  journalists: MediaPersona[]; // personas that can write or attend (white cell pickers)
};

const personaView = (p: { id: string; key: string; nameEn: string; nameZh: string; handle: string; kind: string; primaryLang: string; voice: string | null }): MediaPersona => ({
  id: p.id,
  key: p.key,
  nameEn: p.nameEn,
  nameZh: p.nameZh,
  handle: p.handle,
  kind: p.kind,
  primaryLang: p.primaryLang,
  voice: p.voice,
});

export async function getMediaState(exerciseId: string, session: Session): Promise<MediaState | null> {
  const ex = await tick(exerciseId);
  if (!ex) return null;
  const isControl = session.role !== "TRAINEE";

  const [threads, sessions, personas] = await Promise.all([
    db.emailThread.findMany({
      where: { exerciseId },
      orderBy: { createdAt: "desc" },
      include: {
        persona: true,
        injectEvent: { select: { inject: { select: { serial: true } } } },
        messages: { orderBy: { createdAt: "asc" }, include: { authorUser: { select: { displayName: true } } } },
      },
    }),
    db.pressSession.findMany({
      where: { exerciseId },
      orderBy: { createdAt: "desc" },
      include: { turns: { orderBy: { createdAt: "asc" }, include: { persona: true, authorUser: { select: { displayName: true } } } } },
    }),
    db.persona.findMany({ where: { scenarioId: ex.scenarioId }, orderBy: [{ kind: "asc" }, { key: "asc" }] }),
  ]);
  const byKey = new Map(personas.map((p) => [p.key, p]));

  const threadViews: InboxThread[] = threads
    .map((t) => {
      const visible = t.messages.filter((m) => isControl || m.status === "SENT");
      const sent = t.messages.filter((m) => m.status === "SENT");
      const firstOut = sent.find((m) => m.direction === "OUT");
      return {
        id: t.id,
        persona: personaView(t.persona),
        subjectEn: t.subjectEn,
        subjectZh: t.subjectZh,
        deadlineMin: t.deadlineMin,
        unread: sent.some((m) => m.direction === "IN" && !m.readByTeam),
        answered: sent.at(-1)?.direction === "OUT",
        answeredInTime: t.deadlineMin == null ? null : firstOut ? firstOut.scenarioMin <= t.deadlineMin : null,
        lastMin: sent.at(-1)?.scenarioMin ?? 0,
        injectSerial: isControl ? (t.injectEvent?.inject?.serial ?? null) : null,
        messages: visible.map((m) => ({
          id: m.id,
          direction: m.direction as "IN" | "OUT",
          source: m.source,
          status: m.status,
          writtenBy: m.authorUser?.displayName ?? null,
          lang: m.lang,
          body: m.body,
          bodyAlt: m.bodyAlt,
          scenarioMin: m.scenarioMin,
        })),
      };
    })
    .filter((t) => t.messages.length > 0)
    .sort((a, b) => b.lastMin - a.lastMin);

  const pressViews: PressSessionView[] = sessions.map((s) => {
    const turns = s.turns.filter((t) => isControl || t.status === "DONE");
    return {
      id: s.id,
      status: s.status as PressSessionView["status"],
      titleEn: s.titleEn,
      titleZh: s.titleZh,
      briefEn: s.briefEn,
      briefZh: s.briefZh,
      attendees: s.attendees.split(",").filter(Boolean).map((k) => byKey.get(k)).filter((p) => p !== undefined).map(personaView),
      maxQuestions: s.maxQuestions,
      questionsAsked: s.turns.filter((t) => t.role === "JOURNALIST" && t.status === "DONE").length,
      turns: turns.map((t) => ({
        id: t.id,
        role: t.role as PressTurnView["role"],
        status: t.status,
        source: t.source,
        persona: t.persona ? personaView(t.persona) : null,
        writtenBy: t.authorUser?.displayName ?? null,
        lang: t.lang,
        text: t.text,
        textAlt: t.textAlt,
        scenarioMin: t.scenarioMin,
      })),
    };
  });

  return {
    exercise: {
      id: ex.id,
      status: ex.status,
      clock: scenarioClock(ex),
      speed: ex.speed,
      journalistMode: ex.journalistMode,
      teamHandle: ex.teamHandle,
      teamName: ex.teamName,
      teamNameZh: ex.teamNameZh,
    },
    threads: threadViews,
    press: pressViews,
    journalists: personas.filter((p) => p.kind === "JOURNALIST" || p.kind === "MEDIA").map(personaView),
  };
}

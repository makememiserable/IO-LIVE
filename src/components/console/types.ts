export type ConsoleInject = {
  id: string;
  serial: string;
  offsetMin: number;
  phase: string;
  channel: string;
  personaKey: string | null;
  subjectEn: string | null;
  subjectZh: string | null;
  contentEn: string;
  contentZh: string;
  expectedActionEn: string;
  expectedActionZh: string;
  controllerNotes: string;
  disinfo: { type: string; technique: string; truthEn: string; truthZh: string; amplification: string } | null;
  mediaCount: number;
};

export type ConsolePersona = {
  id: string;
  key: string;
  handle: string;
  nameEn: string;
  nameZh: string;
  kind: string;
  primaryLang: string;
};

"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { MediaAssetView } from "@/lib/media-library";
import { deleteMediaAsset, updateMediaAsset } from "@/app/actions/disinfo";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from "@/lib/constants";
import { ExerciseMark } from "../feed/MediaGallery";

const input = "w-full rounded border border-slate-300 bg-white px-2 py-1 text-[13px]";

/** Sends one file as the raw request body, reporting progress (fetch cannot report upload progress). */
function uploadFile(exerciseId: string, file: File, onProgress: (pct: number) => void): Promise<MediaAssetView> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/uploads?exerciseId=${encodeURIComponent(exerciseId)}&name=${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let body: { error?: string } & Partial<MediaAssetView> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 200 && body.id) resolve(body as MediaAssetView);
      else reject(new Error(body.error ?? "uploadFailed"));
    };
    xhr.onerror = () => reject(new Error("uploadFailed"));
    xhr.send(file);
  });
}

/** Thumbnail for a photo or video in the library or composer. */
export function Thumb({ a, size = 72 }: { a: MediaAssetView; size?: number }) {
  return (
    <div className="relative shrink-0 overflow-hidden rounded bg-slate-200" style={{ width: size, height: size }}>
      {a.kind === "VIDEO" ? (
        <>
          <video src={`${a.url}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
          <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[10px] text-white">▶</span>
        </>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- served by our own authenticated route
        <img src={a.url} alt={a.altEn} className="h-full w-full object-cover" />
      )}
    </div>
  );
}

/** Upload button with drag and drop. Calls onUploaded with each finished file. */
export function Uploader({ exerciseId, onUploaded }: { exerciseId: string; onUploaded: (a: MediaAssetView) => void }) {
  const t = useTranslations("dis");
  const ref = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ name: string; pct: number }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function handle(files: FileList | File[]) {
    setErr(null);
    for (const f of Array.from(files)) {
      const isVideo = f.type.startsWith("video/");
      if (f.size > (isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
        setErr(t("errors.tooLarge"));
        continue;
      }
      setProgress((p) => [...p, { name: f.name, pct: 0 }]);
      try {
        const a = await uploadFile(exerciseId, f, (pct) => setProgress((p) => p.map((x) => (x.name === f.name ? { ...x, pct } : x))));
        onUploaded(a);
      } catch (e) {
        const code = e instanceof Error ? e.message : "uploadFailed";
        setErr(t.has(`errors.${code}`) ? t(`errors.${code}` as "errors.invalid") : t("errors.uploadFailed"));
      } finally {
        setProgress((p) => p.filter((x) => x.name !== f.name));
      }
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void handle(e.dataTransfer.files);
      }}
      className={`rounded border-2 border-dashed p-3 text-center text-[13px] ${over ? "border-sky-500 bg-sky-50" : "border-slate-300"}`}
    >
      <input ref={ref} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => e.target.files && void handle(e.target.files)} />
      <button type="button" onClick={() => ref.current?.click()} className="rounded bg-slate-900 px-3 py-1 font-semibold text-white">
        {t("upload")}
      </button>
      <p className="mt-1 text-[12px] text-slate-500">{t("uploadHint")}</p>
      {progress.map((p) => (
        <div key={p.name} className="mt-1 text-left text-[12px]">
          <span className="truncate">{p.name}</span>
          <div className="h-1.5 rounded bg-slate-200">
            <div className="h-1.5 rounded bg-sky-500" style={{ width: `${p.pct}%` }} />
          </div>
        </div>
      ))}
      {err && <p className="mt-1 text-[12px] text-red-700">{err}</p>}
    </div>
  );
}

/** One library entry: preview, alt text and the verification clues trainees will find. */
function AssetEditor({ a, onSaved, onDeleted }: { a: MediaAssetView; onSaved: (a: MediaAssetView) => void; onDeleted: () => void }) {
  const t = useTranslations("dis");
  const [open, setOpen] = useState(false);
  const [altEn, setAltEn] = useState(a.altEn);
  const [altZh, setAltZh] = useState(a.altZh);
  const [clues, setClues] = useState(() => ({
    reverse: a.clues.reverse ?? { en: "", zh: "" },
    metadata: a.clues.metadata ?? { en: "", zh: "" },
    forensic: a.clues.forensic ?? { en: "", zh: "" },
  }));
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    const r = await updateMediaAsset({ assetId: a.id, altEn, altZh, clues });
    if (r.ok) {
      onSaved(r.data);
      setMsg(t("saved"));
    } else setMsg(t("errors.invalid"));
  }
  async function remove() {
    const r = await deleteMediaAsset(a.id);
    if (r.ok) onDeleted();
    else setMsg(t.has(`errors.${r.error}`) ? t(`errors.${r.error}` as "errors.invalid") : t("errors.invalid"));
  }

  return (
    <li className="rounded border border-slate-200 bg-white p-2">
      <div className="flex gap-2">
        <div className="relative">
          <ExerciseMark />
          <Thumb a={a} />
        </div>
        <div className="min-w-0 flex-1 text-[12px]">
          <p className="truncate font-semibold">{a.name}</p>
          <p className="text-slate-500">
            {a.kind === "VIDEO" ? t("video") : t("photo")} · {(a.bytes / 1024 / 1024).toFixed(1)} MB · {a.source === "SCENARIO" ? t("fromScenario") : t("uploaded")} · {t("usedIn", { count: a.usedIn })}
          </p>
          <p className="text-slate-500">{Object.keys(a.clues).length ? t("cluesSet", { count: Object.keys(a.clues).length }) : t("noClues")}</p>
          <div className="mt-1 flex gap-2">
            <button type="button" onClick={() => setOpen((o) => !o)} className="text-sky-700 hover:underline">{open ? t("closeEditor") : t("editClues")}</button>
            <a href={a.url} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">{t("view")}</a>
            {a.source === "UPLOAD" && a.usedIn === 0 && <button type="button" onClick={remove} className="text-red-700 hover:underline">{t("delete")}</button>}
          </div>
        </div>
      </div>
      {open && (
        <div className="mt-2 space-y-2 text-[12px]">
          <input value={altEn} onChange={(e) => setAltEn(e.target.value)} placeholder={t("altEn")} aria-label={t("altEn")} className={input} />
          <input value={altZh} onChange={(e) => setAltZh(e.target.value)} placeholder={t("altZh")} aria-label={t("altZh")} className={input} />
          <p className="text-slate-500">{t("cluesHelp")}</p>
          {(["reverse", "metadata", "forensic"] as const).map((k) => (
            <fieldset key={k} className="space-y-1">
              <legend className="font-semibold">{t(`check.${k === "reverse" ? "REVERSE" : k === "metadata" ? "METADATA" : "FORENSIC"}` as "check.REVERSE")}</legend>
              <textarea value={clues[k].en} onChange={(e) => setClues((c) => ({ ...c, [k]: { ...c[k], en: e.target.value } }))} placeholder={t(`cluePh.${k}` as "cluePh.reverse")} rows={2} className={input} />
              <textarea value={clues[k].zh} onChange={(e) => setClues((c) => ({ ...c, [k]: { ...c[k], zh: e.target.value } }))} placeholder={t("clueZhPh")} rows={2} className={input} />
            </fieldset>
          ))}
          <button type="button" onClick={save} className="rounded bg-slate-900 px-3 py-1 font-semibold text-white">{t("save")}</button>
          {msg && <span className="ml-2 text-slate-600">{msg}</span>}
        </div>
      )}
    </li>
  );
}

export function MediaLibrary({ exerciseId, assets, setAssets }: { exerciseId: string; assets: MediaAssetView[]; setAssets: (fn: (a: MediaAssetView[]) => MediaAssetView[]) => void }) {
  const t = useTranslations("dis");
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <h2 className="font-bold">{t("library")}</h2>
      <p className="text-[12px] text-slate-500">{t("libraryHelp")}</p>
      <Uploader exerciseId={exerciseId} onUploaded={(a) => setAssets((xs) => [a, ...xs])} />
      <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
        {assets.map((a) => (
          <AssetEditor key={a.id} a={a} onSaved={(n) => setAssets((xs) => xs.map((x) => (x.id === n.id ? n : x)))} onDeleted={() => setAssets((xs) => xs.filter((x) => x.id !== a.id))} />
        ))}
      </ul>
    </div>
  );
}

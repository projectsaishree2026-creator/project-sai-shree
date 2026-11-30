"use client";

/** Login page of the secret editor URL this page is served at (e.g. /ss-x7k2m9q4/login). */
const loginUrl = () => `${window.location.pathname.replace(/\/$/, "")}/login`;

import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  ExternalLink,
  HeartPulse,
  Info,
  Loader2,
  LogOut,
  Menu as MenuIcon,
  Newspaper,
  Plus,
  Quote,
  RotateCcw,
  Search,
  Stethoscope,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { COLLECTIONS, COLLECTION_KEYS, type CollectionKey } from "@/lib/admin/collections";
import { CONFIG, type Item, type ListConfig } from "./config";
import { Fields, move, type FieldCtx } from "./fields";
import { Drawer, IconButton, Menu, ToastView, UnsavedBadge, btn } from "./ui";

/** `key` = the section this data belongs to, so a list editor never renders another section's data. */
type Loaded = { key: CollectionKey; data: Item | Item[]; version: string; mode: "github" | "local" };
type Toast = { kind: "ok" | "error"; text: string } | null;

const SECTION_ICONS: Record<CollectionKey, LucideIcon> = {
  clinic: Building2,
  doctors: Stethoscope,
  services: HeartPulse,
  faq: CircleHelp,
  testimonials: Quote,
  blog: Newspaper,
};

export function AdminEditor() {
  const [section, setSection] = useState<CollectionKey>("clinic");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [draft, setDraft] = useState<Item | Item[] | null>(null);
  /** section whose load failed (shows a reload button instead of the spinner) */
  const [failed, setFailed] = useState<CollectionKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<Toast>(null);
  const [services, setServices] = useState<Item[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  /** index in the list that is open, for list sections */
  const [selected, setSelected] = useState(0);
  /** indexes of items added in this session (unsaved) */
  const [newIdx, setNewIdx] = useState<Set<number>>(new Set());
  /* UI-only state */
  const [navOpen, setNavOpen] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  // After switching sections, `loaded`/`draft` still hold the previous section until the
  // fetch finishes. Only render (and allow saving) once they belong to the current section.
  const ready = !!draft && loaded?.key === section;
  const loading = !ready && failed !== section;
  const dirty = useMemo(() => !!loaded && JSON.stringify(loaded.data) !== JSON.stringify(draft), [loaded, draft]);

  useEffect(() => {
    let cancelled = false;
    const fail = (text: string) => {
      setFailed(section);
      setToast({ kind: "error", text });
    };
    (async () => {
      try {
        const res = await fetch(`/api/admin/content/${section}`, { cache: "no-store" });
        if (res.status === 401) return void (window.location.href = loginUrl());
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) return fail(json.error || "Could not load this section");
        setLoaded({ key: section, data: json.data, version: json.version, mode: json.mode });
        setDraft(structuredClone(json.data));
        setSelected(0);
        setNewIdx(new Set());
        if (section === "services") setServices(json.data);
      } catch {
        if (!cancelled) fail("Could not load this section. Check your connection and try again.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [section]);

  // Department dropdowns need the service list
  useEffect(() => {
    fetch("/api/admin/content/services", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setServices(j.data));
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // UI: success toasts fade out on their own; the "Saved" button state lasts ~2 s.
  useEffect(() => {
    if (toast?.kind !== "ok") return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(false), 2200);
    return () => clearTimeout(t);
  }, [justSaved]);

  function switchTo(key: CollectionKey) {
    if (key === section) return;
    if (dirty && !confirm("You have unsaved changes. Discard them?")) return;
    setErrors({});
    setToast(null);
    setFailed(null);
    setSection(key);
  }

  async function save() {
    if (!draft || !loaded || !ready) return;
    const cfg = CONFIG[section];
    const data = cfg.kind === "list" && cfg.finalize ? (draft as Item[]).map(cfg.finalize) : draft;
    setSaving(true);
    setErrors({});
    setToast(null);
    const summary =
      cfg.kind === "list"
        ? (draft as Item[])
            .filter((it, i) => JSON.stringify(it) !== JSON.stringify((loaded.data as Item[])[i]))
            .map((it) => cfg.title(it))
            .slice(0, 3)
            .join(", ")
        : "";
    const res = await fetch(`/api/admin/content/${section}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data, version: loaded.version, summary }),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.status === 401) return void (window.location.href = loginUrl());
    if (!res.ok) {
      const map: Record<string, string> = {};
      for (const i of json.issues ?? []) map[i.path] ??= i.message;
      setErrors(map);
      // jump to the first list item with a problem
      const first = Object.keys(map)[0];
      if (cfg.kind === "list" && first && /^\d+/.test(first)) setSelected(Number(first.split(".")[0]));
      return setToast({ kind: "error", text: json.error || "Save failed" });
    }
    const next: Loaded = { key: section, data: json.data, version: json.version, mode: json.mode };
    setLoaded(next);
    setDraft(structuredClone(json.data));
    setNewIdx(new Set());
    if (section === "services") setServices(json.data);
    setLastSaved(new Date()); // UI only
    setJustSaved(true); // UI only
    setToast({
      kind: "ok",
      text: json.mode === "github" ? "Saved. The live website will update in about 1–2 minutes." : "Saved to the local content files (development mode).",
    });
  }

  async function logout() {
    if (dirty && !confirm("You have unsaved changes. Log out anyway?")) return;
    await fetch("/api/admin/login", { method: "DELETE" });
    window.location.href = loginUrl();
  }

  function discard() {
    if (!loaded) return;
    setDraft(structuredClone(loaded.data));
    setErrors({});
    setNewIdx(new Set());
  }

  const cfg = CONFIG[section];
  const ctxBase = { errors, services, previews, addPreview: (p: string, u: string) => setPreviews((x) => ({ ...x, [p]: u })) };
  const label = COLLECTIONS[section].label;
  const conflict = toast?.kind === "error" && /changed since you opened it/i.test(toast.text);
  const showMobileBar = ready && (dirty || saving || justSaved);

  const saveButton = (extra?: string) => (
    <button
      type="button"
      onClick={save}
      disabled={!ready || !dirty || saving}
      className={cn(btn.base, btn.md, btn.primary, justSaved && !dirty && "disabled:bg-success disabled:text-white", extra)}
    >
      {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />}
      <span aria-live="polite">{saving ? "Saving…" : justSaved && !dirty ? "Saved" : "Save changes"}</span>
    </button>
  );

  const sidebar = (onPick?: () => void) => (
    <Sidebar
      section={section}
      dirty={dirty}
      mode={loaded?.mode}
      lastSaved={lastSaved}
      onSelect={(k) => {
        onPick?.();
        switchTo(k);
      }}
      onLogout={logout}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-paper text-ink-900">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-line bg-white lg:block">{sidebar()}</aside>

        {/* Mobile / tablet top bar */}
        <div className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-white/90 px-2 backdrop-blur-md lg:hidden">
          <IconButton label="Open sections menu" aria-expanded={navOpen} onClick={() => setNavOpen(true)} className="size-11 sm:size-11">
            <MenuIcon size={20} aria-hidden />
          </IconButton>
          <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">{label}</h1>
          {dirty && <span className="mr-2 size-2 rounded-full bg-amber-500" role="img" aria-label="Unsaved changes" />}
        </div>
        <Drawer open={navOpen} onClose={() => setNavOpen(false)} side="left" label="Sections">
          <IconButton label="Close menu" onClick={() => setNavOpen(false)} className="absolute right-2 top-3 z-10 size-11 sm:size-11">
            <X size={18} aria-hidden />
          </IconButton>
          {sidebar(() => setNavOpen(false))}
        </Drawer>

        <div className="lg:pl-[260px]">
          {/* Desktop header */}
          <header className="sticky top-0 z-20 hidden border-b border-line bg-paper/85 backdrop-blur-md lg:block">
            <div className="mx-auto flex max-w-[880px] items-center gap-3 px-8 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <h1 className="truncate text-lg font-semibold tracking-tight text-ink-900">{label}</h1>
                  {dirty && <UnsavedBadge />}
                </div>
                <p className="mt-0.5 truncate text-sm text-ink-500">{cfg.description}</p>
              </div>
              {dirty && !saving && (
                <button type="button" onClick={discard} className={cn(btn.base, btn.md, btn.ghost)}>
                  <RotateCcw size={15} aria-hidden /> Discard
                </button>
              )}
              {saveButton()}
            </div>
          </header>

          <main className={cn("mx-auto max-w-[880px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8", showMobileBar ? "pb-32 lg:pb-16" : "pb-16")}>
            <p className="mb-4 text-sm text-ink-500 lg:hidden">{cfg.description}</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={section} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                <div className="mb-5 flex gap-3 rounded-xl border border-brand-100 bg-brand-50/70 px-4 py-3 text-[13px] leading-relaxed text-ink-700">
                  <Info size={16} className="mt-0.5 shrink-0 text-brand-600" aria-hidden />
                  <p>{cfg.intro}</p>
                </div>
                {!ready ? (
                  loading ? (
                    <LoadingCards />
                  ) : (
                    <div className="rounded-xl border border-line bg-white p-8 text-center shadow-sm">
                      <CircleAlert size={22} className="mx-auto text-red-500" aria-hidden />
                      <p className="mt-3 font-medium text-ink-900">This section didn’t load</p>
                      <p className="mt-1 text-sm text-ink-500">Check your connection, then reload the page.</p>
                      <button type="button" onClick={() => window.location.reload()} className={cn(btn.base, btn.md, btn.secondary, "mt-5")}>
                        <RotateCcw size={15} aria-hidden /> Reload page
                      </button>
                    </div>
                  )
                ) : cfg.kind === "object" ? (
                  <Fields fields={cfg.fields} value={draft as Item} onChange={setDraft} path="" ctx={{ ...ctxBase, isNew: true }} />
                ) : (
                  <ListEditor
                    cfg={cfg}
                    icon={SECTION_ICONS[section]}
                    items={draft as Item[]}
                    setItems={setDraft}
                    selected={selected}
                    setSelected={setSelected}
                    newIdx={newIdx}
                    setNewIdx={setNewIdx}
                    ctxBase={ctxBase}
                    dirty={dirty}
                    saveButton={saveButton()}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Mobile save bar */}
        <AnimatePresence>
          {showMobileBar && (
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "tween", duration: 0.2 }}
              className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md lg:hidden"
            >
              <div className="mx-auto flex max-w-[880px] items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink-700">{dirty ? "Unsaved changes" : "All changes saved"}</p>
                {dirty && !saving && (
                  <button type="button" onClick={discard} className={cn(btn.base, btn.md, btn.ghost, "px-3")}>
                    Discard
                  </button>
                )}
                {saveButton()}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <ToastView
          toast={toast}
          onClose={() => setToast(null)}
          raised={showMobileBar}
          action={conflict ? { label: "Reload", onClick: () => window.location.reload() } : undefined}
        />
      </div>
    </MotionConfig>
  );
}

function Sidebar({
  section,
  dirty,
  mode,
  lastSaved,
  onSelect,
  onLogout,
}: {
  section: CollectionKey;
  dirty: boolean;
  mode?: "github" | "local";
  lastSaved: Date | null;
  onSelect: (k: CollectionKey) => void;
  onLogout: () => void;
}) {
  const item = "flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 lg:h-10";
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pb-4 pt-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={36} height={36} className="size-9 rounded-lg border border-line bg-white object-contain p-0.5" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-900">Sai Shree Polyclinic</p>
          <p className="text-xs text-ink-500">Website editor</p>
        </div>
      </div>
      <nav aria-label="Sections" className="flex-1 overflow-y-auto px-3 pb-3">
        <p className="px-3 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Content</p>
        <ul className="space-y-0.5">
          {COLLECTION_KEYS.map((k) => {
            const Icon = SECTION_ICONS[k];
            const active = k === section;
            return (
              <li key={k}>
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onSelect(k)}
                  className={cn("group relative", item, active ? "bg-brand-50 font-medium text-brand-800" : "text-ink-600 hover:bg-surface hover:text-ink-900")}
                >
                  {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-brand-600" aria-hidden />}
                  <Icon size={17} className={cn("shrink-0", active ? "text-brand-600" : "text-ink-400 group-hover:text-ink-600")} aria-hidden />
                  <span className="flex-1 text-left">{COLLECTIONS[k].label}</span>
                  {active && dirty && <span className="size-1.5 rounded-full bg-amber-500" role="img" aria-label="Unsaved changes" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-0.5 border-t border-line p-3">
        <a href="/" target="_blank" rel="noopener noreferrer" className={cn(item, "text-ink-600 hover:bg-surface hover:text-ink-900")}>
          <ExternalLink size={16} className="text-ink-400" aria-hidden /> View website
        </a>
        <button type="button" onClick={onLogout} className={cn(item, "text-ink-600 hover:bg-surface hover:text-ink-900")}>
          <LogOut size={16} className="text-ink-400" aria-hidden /> Log out
        </button>
        <div className="mt-2 rounded-lg bg-paper px-3 py-2.5 text-xs leading-relaxed text-ink-500">
          <p className="flex items-center gap-2 font-medium text-ink-600">
            <span className={cn("size-1.5 shrink-0 rounded-full", mode === "github" ? "bg-success" : mode === "local" ? "bg-amber-500" : "bg-ink-300")} aria-hidden />
            {mode === "github" ? "Publishing via GitHub" : mode === "local" ? "Local files (development)" : "Connecting…"}
          </p>
          <p className="pl-3.5">
            {lastSaved
              ? `Last saved at ${lastSaved.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
              : mode === "github"
                ? "Saved changes go live in ~1–2 min"
                : " "}
          </p>
        </div>
      </div>
    </div>
  );
}

function LoadingCards() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      {[0, 1].map((i) => (
        <div key={i} className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="h-2.5 w-24 rounded-full bg-surface-2 motion-safe:animate-pulse" />
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {[0, 1, 2, 3].map((j) => (
              <div key={j}>
                <div className="h-2.5 w-20 rounded-full bg-surface-2 motion-safe:animate-pulse" />
                <div className="mt-2.5 h-[42px] rounded-lg bg-surface motion-safe:animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ItemAvatar({ cfg, it, previews, icon: Icon, size = "md" }: { cfg: ListConfig; it: Item; previews: Record<string, string>; icon: LucideIcon; size?: "md" | "sm" }) {
  const box = size === "md" ? "size-10" : "size-9";
  if (cfg.image) {
    const img = cfg.image(it);
    return (
      <span className={cn(box, "shrink-0 overflow-hidden rounded-full bg-surface ring-1 ring-line")}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previews[img] || img} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full place-items-center text-ink-400">
            <UserRound size={18} aria-hidden />
          </span>
        )}
      </span>
    );
  }
  const color = typeof it.color === "string" && /^#[0-9a-f]{6}$/i.test(it.color) ? it.color : null;
  if (color && "initials" in it) {
    const initials =
      it.initials ||
      String(it.name || "")
        .split(/\s+/)
        .map((w: string) => w[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();
    return (
      <span
        className={cn(box, "grid shrink-0 place-items-center rounded-full text-[13px] font-semibold text-ink-800")}
        style={{ backgroundColor: `${color}26`, boxShadow: `inset 0 0 0 1px ${color}59` }}
        aria-hidden
      >
        {initials || <Icon size={16} />}
      </span>
    );
  }
  return (
    <span
      className={cn(box, "grid shrink-0 place-items-center rounded-lg", !color && "bg-brand-50 text-brand-600")}
      style={color ? { backgroundColor: `${color}1f`, color } : undefined}
      aria-hidden
    >
      <Icon size={18} />
    </span>
  );
}

function ListEditor({
  cfg,
  icon,
  items,
  setItems,
  selected,
  setSelected,
  newIdx,
  setNewIdx,
  ctxBase,
  dirty,
  saveButton,
}: {
  cfg: ListConfig;
  icon: LucideIcon;
  items: Item[];
  setItems: (v: Item[]) => void;
  selected: number;
  setSelected: (i: number) => void;
  newIdx: Set<number>;
  setNewIdx: (s: Set<number>) => void;
  ctxBase: Omit<FieldCtx, "isNew">;
  dirty: boolean;
  saveButton: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const cur = items[selected];
  const errorRows = new Set(Object.keys(ctxBase.errors).map((k) => Number(k.split(".")[0])));
  /* UI-only: whether the edit drawer is showing `selected` */
  const [open, setOpen] = useState(false);
  const titleId = useId();
  // When a save comes back with errors, open the drawer on the item the editor jumped to.
  const [seenErrors, setSeenErrors] = useState(ctxBase.errors);
  if (ctxBase.errors !== seenErrors) {
    setSeenErrors(ctxBase.errors);
    if (Object.keys(ctxBase.errors).length) setOpen(true);
  }

  // keep "new" markers attached to the right rows when moving/removing
  function remap(fn: (i: number) => number | null) {
    const s = new Set<number>();
    newIdx.forEach((i) => {
      const n = fn(i);
      if (n !== null) s.add(n);
    });
    setNewIdx(s);
  }

  function add() {
    if (!cfg.newItem) return;
    setItems([...items, cfg.newItem()]);
    setNewIdx(new Set([...newIdx, items.length]));
    setSelected(items.length);
    setQ("");
    setOpen(true);
  }
  function remove(i: number) {
    if (!confirm(`Remove “${cfg.title(items[i])}” from the website? You can still Discard before saving.`)) return;
    setItems(items.filter((_, j) => j !== i));
    remap((x) => (x === i ? null : x > i ? x - 1 : x));
    setSelected(Math.max(0, Math.min(i, items.length - 2)));
    setOpen(false);
  }
  function shift(i: number, to: number) {
    setItems(move(items, i, to));
    remap((x) => (x === i ? to : x === to ? i : x));
    setSelected(to);
  }
  function edit(i: number) {
    setSelected(i);
    setOpen(true);
  }

  const visible = items.map((it, i) => ({ it, i })).filter(({ it }) => !q || JSON.stringify(it).toLowerCase().includes(q.toLowerCase()));
  const plural = `${cfg.singular}${cfg.singular.endsWith("s") ? "" : "s"}`;
  const actions = (i: number) => [
    { label: "Move up", icon: <ArrowUp size={15} aria-hidden />, onSelect: () => shift(i, i - 1), disabled: i === 0 },
    { label: "Move down", icon: <ArrowDown size={15} aria-hidden />, onSelect: () => shift(i, i + 1), disabled: i === items.length - 1 },
    ...(cfg.previewPath && !newIdx.has(i) ? [{ label: "View on site", icon: <ExternalLink size={15} aria-hidden />, href: cfg.previewPath(items[i]) }] : []),
    ...(cfg.canAdd ? [{ label: "Delete", icon: <Trash2 size={15} aria-hidden />, onSelect: () => remove(i), danger: true }] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {items.length > 6 ? (
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              type="search"
              aria-label={`Search ${plural}`}
              className="h-11 w-full rounded-lg border border-line-strong bg-white pl-9 pr-3 text-base outline-none transition placeholder:text-ink-400 hover:border-ink-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 sm:h-10 sm:text-sm"
              placeholder={`Search ${plural}`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        ) : (
          <p className="flex-1 text-sm text-ink-500">
            {items.length} {items.length === 1 ? cfg.singular : plural}
          </p>
        )}
        {cfg.canAdd && (
          <button type="button" onClick={add} className={cn(btn.base, btn.md, btn.primary, "ml-auto")}>
            <Plus size={16} aria-hidden /> Add {cfg.singular}
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        {visible.length > 0 ? (
          <ul className="divide-y divide-line">
            {visible.map(({ it, i }) => (
              <li key={i} className="group flex items-center gap-1 pr-2 transition-colors hover:bg-paper">
                <button
                  type="button"
                  onClick={() => edit(i)}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-1 text-left outline-none focus-visible:bg-brand-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
                >
                  <ItemAvatar cfg={cfg} it={it} previews={ctxBase.previews} icon={icon} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-ink-900">{cfg.title(it)}</span>
                      {newIdx.has(i) && <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-amber-200">New</span>}
                      {errorRows.has(i) && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-1.5 py-px text-[11px] font-medium text-red-700 ring-1 ring-red-200">
                          <CircleAlert size={11} aria-hidden /> Fix
                        </span>
                      )}
                    </span>
                    {cfg.subtitle && <span className="mt-0.5 block truncate text-[13px] text-ink-500">{cfg.subtitle(it)}</span>}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-ink-300 transition-colors group-hover:text-ink-500" aria-hidden />
                </button>
                <Menu label={`Actions for ${cfg.title(it)}`} items={actions(i)} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-ink-800">{items.length ? "Nothing matches your search" : `No ${plural} yet`}</p>
            {items.length > 0 ? (
              <button type="button" onClick={() => setQ("")} className={cn(btn.base, btn.sm, btn.ghost, "mt-2 text-brand-700")}>
                Clear search
              </button>
            ) : (
              cfg.canAdd && <p className="mt-1 text-sm text-ink-500">Use “Add {cfg.singular}” to create the first one.</p>
            )}
          </div>
        )}
      </div>

      <Drawer open={open && !!cur} onClose={() => setOpen(false)} labelledBy={titleId}>
        {cur && (
          <>
            <div className="flex items-center gap-3 border-b border-line bg-white py-3 pl-4 pr-2 sm:pl-6 sm:pr-3">
              <ItemAvatar cfg={cfg} it={cur} previews={ctxBase.previews} icon={icon} size="sm" />
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="truncate text-[15px] font-semibold text-ink-900">
                  {cfg.title(cur)}
                </h2>
                <p className="truncate text-xs text-ink-500">{newIdx.has(selected) ? "New, not saved yet" : (cfg.subtitle?.(cur) ?? "")}</p>
              </div>
              {cfg.previewPath && !newIdx.has(selected) && (
                <a
                  href={cfg.previewPath(cur)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(btn.base, btn.sm, btn.ghost, "hidden text-brand-700 hover:text-brand-800 sm:inline-flex")}
                >
                  View on site <ExternalLink size={13} aria-hidden />
                </a>
              )}
              <Menu label={`Actions for ${cfg.title(cur)}`} items={actions(selected)} />
              <IconButton label="Close" onClick={() => setOpen(false)}>
                <X size={18} aria-hidden />
              </IconButton>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
              <Fields
                fields={cfg.fields}
                value={cur}
                onChange={(nv) => setItems(items.map((x, j) => (j === selected ? nv : x)))}
                path={String(selected)}
                ctx={{ ...ctxBase, isNew: newIdx.has(selected) }}
              />
            </div>
            <div className="flex items-center gap-2 border-t border-line bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
              <p className="min-w-0 flex-1 truncate text-xs text-ink-500">{dirty ? "Unsaved changes in this section" : "No unsaved changes"}</p>
              <button type="button" onClick={() => setOpen(false)} className={cn(btn.base, btn.md, btn.secondary)}>
                Done
              </button>
              {saveButton}
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
}

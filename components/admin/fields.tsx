"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, CircleAlert, CircleCheck, CloudUpload, ImagePlus, Loader2, Lock, Plus, Trash2, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Field, Item } from "./config";
import { AutoTextarea, Menu, Switch, btn } from "./ui";

export interface FieldCtx {
  /** Error messages keyed by dotted path, e.g. "3.name" */
  errors: Record<string, string>;
  /** Item hasn't been saved yet → locked fields are editable */
  isNew: boolean;
  services: Item[];
  /** Local previews for images uploaded but not yet deployed */
  previews: Record<string, string>;
  addPreview: (path: string, url: string) => void;
}

/** Shared input look: 44px on phones (16px text, so iOS doesn't zoom), 42px from sm up. */
export const inputCls = cn(
  "block w-full rounded-lg border border-line-strong bg-white px-3 text-base text-ink-900 shadow-[0_1px_1px_rgb(10_22_34/0.03)] outline-none transition-[border-color,box-shadow]",
  "placeholder:text-ink-400 hover:border-ink-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 sm:text-sm",
  "disabled:cursor-not-allowed disabled:bg-surface disabled:text-ink-500 disabled:hover:border-line-strong",
  "aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus:ring-red-500/15",
);
const inputH = "h-11 sm:h-[42px]";
const labelCls = "mb-1.5 block text-[13px] font-medium text-ink-800";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/^dr\.?\s+/, "dr ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** DOM id for the control of a field path ("3.name" → "fld-3-name"). */
export const fieldId = (path: string) => `fld-${path.replace(/[^a-zA-Z0-9_-]/g, "-") || "root"}`;
const join = (a: string, b: string) => (a ? `${a}.${b}` : b);

/** Scroll to a field (by data path) and focus its first control. */
export function focusField(path: string) {
  const el = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(path)}"]`);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  el.querySelector<HTMLElement>("input:not([type=hidden]):not([hidden]),textarea,select,button")?.focus({ preventScroll: true });
}

/* ── Layout helpers ────────────────────────────────────────── */
const isWide = (f: Field) => f.type === "textarea" || f.type === "list" || f.type === "image" || f.type === "repeater" || f.type === "checkbox" || f.type === "slug" || ("wide" in f && !!f.wide);

function Grid({ children, single }: { children: React.ReactNode; single?: boolean }) {
  return <div className={cn("grid grid-cols-1 gap-x-5 gap-y-5", !single && "sm:grid-cols-2")}>{children}</div>;
}

/** Every field path inside a set of fields, with the label to show in an error summary. */
function fieldPaths(fields: Field[], path: string): { path: string; label: string }[] {
  return fields.flatMap((f) => (f.type === "group" ? fieldPaths(f.fields, f.key ? join(path, f.key) : path) : [{ path: join(path, f.key), label: f.label }]));
}

function cardIssues(fields: Field[], path: string, errors: Record<string, string>) {
  const paths = fieldPaths(fields, path);
  return Object.entries(errors).flatMap(([key, message]) => {
    const m = paths.find((p) => key === p.path || key.startsWith(`${p.path}.`));
    if (!m) return [];
    // "sections.0.heading" under "Sections" → "Sections · item 1 · heading"
    const rest = key === m.path ? "" : key.slice(m.path.length + 1);
    const detail = rest
      .split(".")
      .filter(Boolean)
      .map((s) => (/^\d+$/.test(s) ? `item ${Number(s) + 1}` : s))
      .join(" · ");
    return [{ key, label: detail ? `${m.label} · ${detail}` : m.label, message }];
  });
}

function Card({ title, issues, children }: { title?: string; issues: { key: string; label: string; message: string }[]; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white shadow-sm">
      {title && (
        <header className="px-4 pt-4 sm:px-6 sm:pt-5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">{title}</h3>
          <div className="mt-3 h-px bg-line" aria-hidden />
        </header>
      )}
      <div className={cn("px-4 pb-5 sm:px-6 sm:pb-6", title ? "pt-4 sm:pt-5" : "pt-5 sm:pt-6")}>
        {issues.length > 0 && <ErrorSummary issues={issues} />}
        {children}
      </div>
    </section>
  );
}

function ErrorSummary({ issues }: { issues: { key: string; label: string; message: string }[] }) {
  return (
    <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm">
      <p className="flex items-center gap-2 font-medium text-red-800">
        <CircleAlert size={16} aria-hidden /> {issues.length === 1 ? "1 field needs fixing" : `${issues.length} fields need fixing`}
      </p>
      <ul className="mt-1.5 space-y-0.5 pl-6">
        {issues.map((i) => (
          <li key={i.key}>
            <button type="button" onClick={() => focusField(i.key)} className="text-left text-[13px] text-red-700 underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none">
              <span className="font-medium">{i.label}:</span> {i.message}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Helper text / error under a field, with an optional character counter on the right. */
function FieldMeta({ id, help, error, count, max }: { id: string; help?: string; error?: string; count?: number; max?: number }) {
  if (!help && !error && max === undefined) return null;
  const over = max !== undefined && (count ?? 0) > max;
  return (
    <div className="mt-1.5 flex items-start justify-between gap-3 text-xs leading-snug">
      <div className="min-w-0">
        {error ? (
          <p id={`${id}-err`} className="flex items-start gap-1 font-medium text-red-600">
            <CircleAlert size={13} className="mt-px shrink-0" aria-hidden />
            {error}
          </p>
        ) : help ? (
          <p id={`${id}-help`} className="text-ink-500">
            {help}
          </p>
        ) : null}
      </div>
      {max !== undefined && (
        <span className={cn("shrink-0 tabular-nums", over ? "font-medium text-red-600" : "text-ink-500")}>
          {count}/{max}
        </span>
      )}
    </div>
  );
}
const describedBy = (id: string, help?: string, error?: string) => (error ? `${id}-err` : help ? `${id}-help` : undefined);

/* ── Fields ────────────────────────────────────────────────── */
export function Fields({
  fields,
  value,
  onChange,
  path,
  ctx,
  layout = "cards",
}: {
  fields: Field[];
  value: Item;
  onChange: (v: Item) => void;
  path: string;
  ctx: FieldCtx;
  /** "cards": top-level groups become titled cards. "plain": a single grid (inside repeaters). */
  layout?: "cards" | "plain";
}) {
  if (layout === "plain") {
    // Inside a repeater item (already indented in a card): one column reads better.
    return (
      <Grid single>
        {fields.map((f, i) => (
          <FieldView key={`${f.key}-${i}`} field={f} value={value} onChange={onChange} path={path} ctx={ctx} depth={1} />
        ))}
      </Grid>
    );
  }
  // Top level: each group is a card; loose fields in between share an untitled card.
  const blocks: (Field | Field[])[] = [];
  for (const f of fields) {
    const last = blocks[blocks.length - 1];
    if (f.type === "group") blocks.push(f);
    else if (Array.isArray(last)) last.push(f);
    else blocks.push([f]);
  }
  return (
    <div className="space-y-4 sm:space-y-5">
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <Card key={i} issues={cardIssues(b, path, ctx.errors)}>
            <Grid>
              {b.map((f, j) => (
                <FieldView key={`${f.key}-${j}`} field={f} value={value} onChange={onChange} path={path} ctx={ctx} depth={1} />
              ))}
            </Grid>
          </Card>
        ) : (
          <FieldView key={`${b.key}-${i}`} field={b} value={value} onChange={onChange} path={path} ctx={ctx} depth={0} />
        ),
      )}
    </div>
  );
}

function FieldView({
  field: f,
  value,
  onChange,
  path,
  ctx,
  depth,
  hideLabel,
}: {
  field: Field;
  value: Item;
  onChange: (v: Item) => void;
  path: string;
  ctx: FieldCtx;
  depth: number;
  hideLabel?: boolean;
}) {
  const p = path ? `${path}.${f.key}` : f.key;
  const err = ctx.errors[p];
  const v = f.key ? value?.[f.key] : value;
  const set = (nv: unknown) => onChange({ ...value, [f.key]: nv });
  const id = fieldId(p);
  const wide = isWide(f) && "sm:col-span-2";

  switch (f.type) {
    case "group": {
      const inner = f.key ? (value?.[f.key] ?? {}) : value;
      const children = f.fields.map((sf, i) => (
        <FieldView
          key={`${sf.key}-${i}`}
          field={sf}
          value={inner}
          onChange={(nv) => (f.key ? set(nv) : onChange(nv))}
          path={f.key ? p : path}
          ctx={ctx}
          depth={depth + 1}
          hideLabel={sf.type === "repeater" && sf.label === f.label}
        />
      ));
      // A group inside a card flows into the parent grid; a top-level group is its own card.
      if (depth > 0) return <div className="contents">{children}</div>;
      return (
        <Card title={f.label} issues={cardIssues(f.fields, f.key ? p : path, ctx.errors)}>
          <Grid>{children}</Grid>
        </Card>
      );
    }

    case "text":
    case "url":
    case "email":
    case "date":
    case "number":
    case "textarea": {
      const locked = f.lockedWhenSaved && !ctx.isNew;
      const str = v === undefined || v === null ? "" : String(v);
      const common = {
        id,
        "aria-invalid": err ? true : undefined,
        "aria-describedby": describedBy(id, f.help, err),
        placeholder: f.placeholder,
      } as const;
      return (
        <div data-field={p} className={cn("min-w-0", wide)}>
          <label htmlFor={id} className={labelCls}>
            {f.label}
          </label>
          {f.type === "textarea" ? (
            <AutoTextarea {...common} className={cn(inputCls, "py-2.5 leading-relaxed")} minRows={f.rows ?? 3} value={str} onChange={(e) => set(e.target.value)} />
          ) : (
            <div className="relative">
              <input
                {...common}
                className={cn(inputCls, inputH, locked && "pr-9")}
                type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "email" ? "email" : "text"}
                inputMode={f.type === "number" ? "decimal" : f.type === "email" ? "email" : f.type === "url" ? "url" : undefined}
                step={f.type === "number" ? "any" : undefined}
                value={str}
                disabled={locked}
                onChange={(e) => set(f.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)}
              />
              {locked && <Lock size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-label="Locked" />}
            </div>
          )}
          <FieldMeta id={id} help={f.help} error={err} count={str.length} max={f.maxLen} />
        </div>
      );
    }

    case "slug": {
      const locked = f.lockedWhenSaved && !ctx.isNew;
      return (
        <div data-field={p} className={cn("min-w-0", wide)}>
          <label htmlFor={id} className={labelCls}>
            {f.label}
          </label>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <input
                id={id}
                className={cn(inputCls, inputH, "font-mono text-[15px] sm:text-[13px]", locked && "pr-9")}
                aria-invalid={err ? true : undefined}
                aria-describedby={describedBy(id, f.help, err)}
                value={v ?? ""}
                disabled={locked}
                onChange={(e) => set(e.target.value.toLowerCase())}
                placeholder="dr-firstname-lastname"
                autoCapitalize="off"
                spellCheck={false}
              />
              {locked && <Lock size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-label="Locked" />}
            </div>
            {!locked && (
              <button type="button" className={cn(btn.base, btn.secondary, inputH, "px-3")} onClick={() => set(slugify(String(value?.[f.from] ?? "")))}>
                <Wand2 size={15} aria-hidden />
                <span className="hidden sm:inline">Make from {f.from}</span>
                <span className="sm:hidden">Generate</span>
              </button>
            )}
          </div>
          <FieldMeta id={id} help={f.help} error={err} />
        </div>
      );
    }

    case "color": {
      const valid = /^#[0-9a-f]{6}$/i.test(v ?? "");
      return (
        <div data-field={p} className={cn("min-w-0", wide)}>
          <label htmlFor={id} className={labelCls}>
            {f.label}
          </label>
          <div className="flex items-center gap-2">
            <label
              className={cn("relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-line-strong shadow-sm focus-within:ring-2 focus-within:ring-brand-500 focus-within:ring-offset-2 sm:size-[42px]", !valid && "bg-[repeating-conic-gradient(var(--color-surface-2)_0_25%,white_0_50%)] bg-[length:12px_12px]")}
              style={valid ? { backgroundColor: v } : undefined}
            >
              <span className="sr-only">Pick {f.label.toLowerCase()}</span>
              <input type="color" className="absolute inset-0 size-full cursor-pointer opacity-0" value={valid ? v : "#000000"} onChange={(e) => set(e.target.value.toUpperCase())} />
            </label>
            <input
              id={id}
              className={cn(inputCls, inputH, "font-mono uppercase")}
              aria-invalid={err ? true : undefined}
              aria-describedby={describedBy(id, f.help, err)}
              value={v ?? ""}
              onChange={(e) => set(e.target.value)}
              placeholder="#0E96E4"
              spellCheck={false}
            />
          </div>
          <FieldMeta id={id} help={f.help} error={err} />
        </div>
      );
    }

    case "select": {
      const opts = f.options === "services" ? ctx.services.map((s) => ({ value: s.slug as string, label: s.name as string })) : f.options.map((o) => ({ value: o, label: o }));
      return (
        <div data-field={p} className={cn("min-w-0", wide)}>
          <label htmlFor={id} className={labelCls}>
            {f.label}
          </label>
          <div className="relative">
            <select
              id={id}
              className={cn(inputCls, inputH, "appearance-none pr-9")}
              aria-invalid={err ? true : undefined}
              aria-describedby={describedBy(id, f.help, err)}
              value={v === undefined ? "" : String(v)}
              onChange={(e) => (f.onPick ? onChange(f.onPick(value, e.target.value, ctx.services)) : set(e.target.value))}
            >
              <option value="" disabled>
                Choose…
              </option>
              {opts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden />
          </div>
          <FieldMeta id={id} help={f.help} error={err} />
        </div>
      );
    }

    case "checkbox":
      return (
        <div data-field={p} className={cn("flex items-center justify-between gap-4 rounded-lg border border-line bg-paper px-4 py-3", wide)}>
          <div className="min-w-0">
            <label htmlFor={id} className="cursor-pointer text-sm font-medium text-ink-800">
              {f.label}
            </label>
            <FieldMeta id={id} help={f.help} error={err} />
          </div>
          <Switch id={id} checked={!!v} onChange={(c) => set(c)} describedBy={describedBy(id, f.help, err)} />
        </div>
      );

    case "list":
      return (
        <StringList
          id={id}
          label={f.label}
          help={f.help}
          error={err}
          errors={ctx.errors}
          path={p}
          value={Array.isArray(v) ? v : []}
          onChange={set}
          placeholder={f.placeholder}
          multiline={f.multiline}
        />
      );

    case "image":
      return <ImageField id={id} path={p} field={f} value={value} onChange={onChange} error={err} ctx={ctx} />;

    case "repeater": {
      const items: Item[] = Array.isArray(v) ? v : [];
      const singular = f.label.toLowerCase().replace(/s$/, "");
      return (
        <div data-field={p} className={cn("min-w-0", wide)}>
          {!hideLabel && <p className={labelCls}>{f.label}</p>}
          {items.length > 0 ? (
            <ul className="space-y-2">
              {items.map((it, i) => (
                <RepeaterItem
                  key={i}
                  title={f.itemTitle(it, i)}
                  hasError={Object.keys(ctx.errors).some((k) => k.startsWith(`${p}.${i}.`))}
                  onUp={i > 0 ? () => set(move(items, i, i - 1)) : undefined}
                  onDown={i < items.length - 1 ? () => set(move(items, i, i + 1)) : undefined}
                  onRemove={() => confirm(`Remove “${f.itemTitle(it, i)}”?`) && set(items.filter((_, j) => j !== i))}
                >
                  <Fields fields={f.fields} value={it} onChange={(nv) => set(items.map((x, j) => (j === i ? nv : x)))} path={`${p}.${i}`} ctx={ctx} layout="plain" />
                </RepeaterItem>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-center text-sm text-ink-500">No {f.label.toLowerCase()} yet.</p>
          )}
          <button type="button" onClick={() => set([...items, f.newItem()])} className={cn(btn.base, btn.sm, btn.secondary, "mt-3")}>
            <Plus size={15} aria-hidden /> Add {singular}
          </button>
          <FieldMeta id={id} help={f.help} error={err} />
        </div>
      );
    }
  }
}

export function move<T>(arr: T[], from: number, to: number) {
  const a = [...arr];
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  return a;
}

function RepeaterItem({ title, children, onUp, onDown, onRemove, hasError }: { title: string; children: React.ReactNode; onUp?: () => void; onDown?: () => void; onRemove: () => void; hasError: boolean }) {
  const [open, setOpen] = useState(hasError);
  // Open an item as soon as the server reports a problem inside it.
  const [hadError, setHadError] = useState(hasError);
  if (hasError !== hadError) {
    setHadError(hasError);
    if (hasError) setOpen(true);
  }
  return (
    <li className={cn("rounded-lg border bg-white", hasError ? "border-red-300" : "border-line")}>
      <div className="flex items-center gap-1 py-0.5 pl-1 pr-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm font-medium text-ink-800 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:min-h-10"
        >
          <ChevronRight size={16} className={cn("shrink-0 text-ink-400 transition-transform motion-reduce:transition-none", open && "rotate-90")} aria-hidden />
          <span className="truncate">{title}</span>
          {hasError && <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-red-200">Needs fixing</span>}
        </button>
        <Menu
          label={`Actions for ${title}`}
          items={[
            { label: "Move up", icon: <ArrowUp size={15} aria-hidden />, onSelect: () => onUp?.(), disabled: !onUp },
            { label: "Move down", icon: <ArrowDown size={15} aria-hidden />, onSelect: () => onDown?.(), disabled: !onDown },
            { label: "Remove", icon: <Trash2 size={15} aria-hidden />, onSelect: onRemove, danger: true },
          ]}
        />
      </div>
      {open && <div className="border-t border-line bg-paper/60 px-3 py-4 sm:px-5 sm:py-5">{children}</div>}
    </li>
  );
}

/** Kept for compatibility; the editor now uses ⋯ menus instead. */
export function IconBtn({ label, onClick, children, danger }: { label: string; onClick?: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={!onClick}
      onClick={onClick}
      className={cn("grid size-9 place-items-center rounded-lg text-ink-500 transition hover:bg-surface disabled:opacity-30", danger && "hover:bg-red-50 hover:text-red-600")}
    >
      {children}
    </button>
  );
}

function StringList({
  id,
  label,
  help,
  error,
  errors,
  path,
  value,
  onChange,
  placeholder,
  multiline,
}: {
  id: string;
  label: string;
  help?: string;
  error?: string;
  errors: Record<string, string>;
  path: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  multiline?: boolean;
}) {
  const update = (i: number, s: string) => onChange(value.map((x, j) => (j === i ? s : x)));
  return (
    <div data-field={path} className="min-w-0 sm:col-span-2" role="group" aria-labelledby={`${id}-label`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span id={`${id}-label`} className="text-[13px] font-medium text-ink-800">
          {label}
        </span>
        <span className="text-xs text-ink-500">{value.length === 1 ? "1 item" : `${value.length} items`}</span>
      </div>
      {value.length > 0 ? (
        <ul className="space-y-2">
          {value.map((s, i) => {
            const rowErr = errors[`${path}.${i}`];
            const rowId = i === 0 ? id : `${id}-${i}`;
            return (
              <li key={i} data-field={`${path}.${i}`}>
                <div className="flex items-start gap-1">
                  {multiline ? (
                    <AutoTextarea
                      id={rowId}
                      aria-label={`${label} ${i + 1}`}
                      aria-invalid={rowErr ? true : undefined}
                      className={cn(inputCls, "py-2.5 leading-relaxed")}
                      minRows={2}
                      value={s}
                      placeholder={placeholder}
                      onChange={(e) => update(i, e.target.value)}
                    />
                  ) : (
                    <input
                      id={rowId}
                      aria-label={`${label} ${i + 1}`}
                      aria-invalid={rowErr ? true : undefined}
                      className={cn(inputCls, inputH)}
                      value={s}
                      placeholder={placeholder}
                      onChange={(e) => update(i, e.target.value)}
                    />
                  )}
                  <Menu
                    label={`Actions for ${label.toLowerCase()} ${i + 1}`}
                    items={[
                      { label: "Move up", icon: <ArrowUp size={15} aria-hidden />, onSelect: () => onChange(move(value, i, i - 1)), disabled: i === 0 },
                      { label: "Move down", icon: <ArrowDown size={15} aria-hidden />, onSelect: () => onChange(move(value, i, i + 1)), disabled: i === value.length - 1 },
                      { label: "Remove", icon: <Trash2 size={15} aria-hidden />, onSelect: () => onChange(value.filter((_, j) => j !== i)), danger: true },
                    ]}
                  />
                </div>
                {rowErr && (
                  <p className="mt-1 flex items-start gap-1 text-xs font-medium text-red-600">
                    <CircleAlert size={13} className="mt-px shrink-0" aria-hidden />
                    {rowErr}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-3 text-sm text-ink-500">None yet.</p>
      )}
      <button type="button" onClick={() => onChange([...value, ""])} className={cn(btn.base, btn.sm, btn.ghost, "mt-2 -ml-2 text-brand-700 hover:text-brand-800")}>
        <Plus size={15} aria-hidden /> Add
      </button>
      <FieldMeta id={id} help={help} error={error} />
    </div>
  );
}

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

function ImageField({
  id,
  path,
  field: f,
  value,
  onChange,
  error,
  ctx,
}: {
  id: string;
  path: string;
  field: Extract<Field, { type: "image" }>;
  value: Item;
  onChange: (v: Item) => void;
  error?: string;
  ctx: FieldCtx;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  /** Name/size of the last file picked, for display only */
  const [picked, setPicked] = useState<{ name: string; size: number } | null>(null);
  const src: string = value?.[f.key] ?? "";

  async function upload(file: File) {
    setBusy(true);
    setMsg(null);
    setPicked({ name: file.name, size: file.size });
    const form = new FormData();
    form.set("file", file);
    form.set("folder", f.folder);
    form.set("name", String(value?.[f.nameFrom] || "image"));
    const res = await fetch("/api/admin/upload", { method: "POST", body: form });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg(json.error || "Upload failed");
    ctx.addPreview(json.path, URL.createObjectURL(file));
    onChange({ ...value, [f.key]: json.path });
    setMsg("Uploaded. Click Save to use it on the site.");
  }
  const uploadedOk = msg?.startsWith("Uploaded");

  return (
    <div data-field={path} className="min-w-0 sm:col-span-2">
      <p id={`${id}-label`} className={labelCls}>
        {f.label}
      </p>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const file = e.dataTransfer.files?.[0];
          if (file && !busy) upload(file);
        }}
        className={cn(
          "flex flex-col gap-4 rounded-xl border border-dashed p-4 transition-colors sm:flex-row sm:items-center",
          drag ? "border-brand-500 bg-brand-50" : error ? "border-red-400 bg-red-50/40" : "border-line-strong bg-paper",
        )}
      >
        <div className="relative size-24 shrink-0 overflow-hidden rounded-lg border border-line bg-white shadow-sm">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ctx.previews[src] || src} alt={`${f.label} preview`} className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center text-ink-300">
              <ImagePlus size={28} aria-hidden />
            </div>
          )}
          {busy && (
            <div className="absolute inset-0 grid place-items-center bg-white/80">
              <Loader2 size={22} className="animate-spin text-brand-600" aria-hidden />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink-800">{busy ? "Uploading…" : picked ? picked.name : src ? "Current photo" : "Drag a photo here, or browse"}</p>
          <p className="mt-0.5 text-xs text-ink-500">
            {picked && !busy ? `${formatSize(picked.size)} · ` : ""}WebP, JPG or PNG, under 1.5 MB
          </p>
          {src && (
            <p className="mt-1 truncate font-mono text-[11px] text-ink-500" title={src}>
              {src}
            </p>
          )}
        </div>
        <button
          id={id}
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          aria-describedby={`${id}-label`}
          className={cn(btn.base, btn.md, btn.secondary, "w-full sm:w-auto")}
        >
          {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <CloudUpload size={15} aria-hidden />}
          {busy ? "Uploading…" : src ? "Replace" : "Browse"}
        </button>
        <input ref={input} type="file" accept="image/webp,image/jpeg,image/png" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      {msg && (
        <p role="status" className={cn("mt-1.5 flex items-start gap-1 text-xs", uploadedOk ? "text-emerald-700" : "font-medium text-red-600")}>
          {uploadedOk ? <CircleCheck size={13} className="mt-px shrink-0" aria-hidden /> : <CircleAlert size={13} className="mt-px shrink-0" aria-hidden />}
          {msg}
        </p>
      )}
      <FieldMeta id={id} help={f.help} error={error} />
    </div>
  );
}

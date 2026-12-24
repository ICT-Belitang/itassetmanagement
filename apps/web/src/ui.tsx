import {
  assetStatusLabel,
  auditResultLabel,
  ticketStatusLabel,
  type AssetStatus,
  type AuditResult,
  type TicketStatus,
} from '@itam/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, useGet } from './api';
import { hasRole, type Role } from '@itam/shared';

export const useMe = () => useGet<{ id: string; role: Role }>('/me').data;
export const useCan = (role: Role) => hasRole(useMe()?.role, role);

export function Page({
  title,
  heading,
  back,
  action,
  children,
}: {
  title: string;
  heading?: ReactNode;
  back?: [to: string, label: string];
  action?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} | Aset IT BPR`;
  }, [title]);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12 print:max-w-none print:p-0">
      {back && (
        <Link
          to={back[0]}
          className="mb-1 inline-flex min-h-11 items-center font-medium text-paddy underline-offset-4 hover:underline print:hidden"
        >
          Kembali ke {back[1]}
        </Link>
      )}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 print:hidden">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-balance md:text-[1.75rem]">
          {heading ?? title}
        </h1>
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </div>
      {children}
    </div>
  );
}

const looks = {
  main: 'bg-paddy text-white hover:bg-paddy-deep active:bg-ink',
  plain:
    'border border-edge bg-white text-ink hover:border-paddy hover:bg-paddy-soft active:bg-line',
  stop: 'border border-stop bg-white text-stop hover:bg-stop-soft active:bg-stop active:text-white',
};
export const buttonClass = (look: keyof typeof looks = 'main') =>
  `inline-flex min-h-11 items-center justify-center rounded-lg px-4 font-semibold transition-colors disabled:opacity-50 ${looks[look]}`;

export function Button({
  look,
  busy,
  className = '',
  children,
  ...rest
}: ComponentProps<'button'> & { look?: keyof typeof looks; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy}
      className={`${buttonClass(look)} ${className}`}
    >
      {busy ? 'Menyimpan…' : children}
    </button>
  );
}
export const LinkButton = ({
  to,
  look,
  children,
}: {
  to: string;
  look?: keyof typeof looks;
  children: ReactNode;
}) => (
  <Link to={to} className={buttonClass(look)}>
    {children}
  </Link>
);
export const textLink =
  'font-semibold text-paddy underline decoration-line decoration-2 underline-offset-4 hover:decoration-paddy';

export const Problem = ({ error }: { error: Error | null | undefined }) =>
  error ? (
    <p role="alert" className="rounded-lg bg-stop-soft px-4 py-3 text-stop">
      {error.message}
    </p>
  ) : null;

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl border border-dashed border-edge px-5 py-10 text-center text-soft">
    {children}
  </div>
);

/** Memuat dan gagal tampil sama di semua halaman. */
export function Loaded<T>({
  query,
  children,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined)
    return (
      <>
        {query.error && (
          <div className="mb-4">
            <Problem error={query.error} />
          </div>
        )}
        {children(query.data)}
      </>
    );
  if (query.error)
    return (
      <div className="space-y-3">
        <Problem error={query.error} />
        <Button look="plain" onClick={() => void query.refetch()}>
          Coba lagi
        </Button>
      </div>
    );
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">Memuat data…</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-14 rounded-lg bg-line/70" />
      ))}
    </div>
  );
}

/** Kode aset ditampilkan seperti label yang menempel di barangnya. */
export const Tag = ({ children, big }: { children: string; big?: boolean }) => (
  <span
    className={`relative -top-px inline-flex items-center gap-1.5 rounded-[3px] align-middle border border-ink/70 bg-white font-bold whitespace-nowrap text-ink ${big ? 'px-3 py-1 text-xl' : 'px-1.5 text-sm leading-6'}`}
  >
    <span
      aria-hidden
      className={`rounded-full border border-ink/70 ${big ? 'size-2.5' : 'size-1.5'}`}
    />
    {children}
  </span>
);

const tones = {
  good: 'bg-paddy-soft text-paddy',
  busy: 'bg-husk-soft text-husk',
  stop: 'bg-stop-soft text-stop',
  idle: 'bg-line/60 text-soft',
};
export const Badge = ({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) => (
  <span
    className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap ${tones[tone]}`}
  >
    {children}
  </span>
);
const assetTone = {
  available: 'good',
  assigned: 'idle',
  maintenance: 'busy',
  lost: 'stop',
  retired: 'idle',
} as const;
export const StatusBadge = ({ status }: { status: AssetStatus }) => (
  <Badge tone={assetTone[status]}>{assetStatusLabel[status]}</Badge>
);
const ticketTone = {
  open: 'stop',
  in_progress: 'busy',
  at_vendor: 'busy',
  done: 'good',
  cancelled: 'idle',
} as const;
export const TicketBadge = ({ status }: { status: TicketStatus }) => (
  <Badge tone={ticketTone[status]}>{ticketStatusLabel[status]}</Badge>
);
const auditTone = {
  pending: 'idle',
  found: 'good',
  misplaced: 'busy',
  unexpected: 'busy',
  missing: 'stop',
} as const;
export const ResultBadge = ({ result }: { result: AuditResult }) => (
  <Badge tone={auditTone[result]}>{auditResultLabel[result]}</Badge>
);

export const Facts = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-6 gap-y-4">
    {items.map(([name, value]) => (
      <div key={name}>
        <dt className="text-sm text-soft">{name}</dt>
        <dd className="mt-0.5 font-medium break-words">{value ?? 'Belum diisi'}</dd>
      </div>
    ))}
  </dl>
);
export const Panel = ({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <section className="rounded-xl border border-line bg-white p-4 md:p-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

/* ---------- Tabel: baris menjadi blok di layar sempit ---------- */

const wide = window.matchMedia('(min-width: 768px)');
const useWide = () =>
  useSyncExternalStore(
    (f) => {
      wide.addEventListener('change', f);
      return () => wide.removeEventListener('change', f);
    },
    () => wide.matches,
  );

export interface Column<T> {
  head: string;
  cell: (row: T) => ReactNode;
  right?: boolean;
  /** Tempatnya di ponsel. Bawaan: baris kecil di bawah judul. */
  phone?: 'title' | 'end' | 'hide';
  /** Kolom utama diberi ruang; kolom pelengkap hanya di layar yang lapang. */
  size?: 'wide' | 'extra';
}
const sizes = (c: { size?: 'wide' | 'extra' }) =>
  c.size === 'wide' ? 'min-w-52' : c.size === 'extra' ? 'hidden xl:table-cell' : '';

export function Table<T extends { id: string }>({
  rows,
  columns,
  to,
  empty,
  selected,
  onSelect,
}: {
  rows: T[];
  columns: Column<T>[];
  to?: (row: T) => string;
  empty: ReactNode;
  selected?: Set<string>;
  onSelect?: (ids: string[], on: boolean) => void;
}) {
  const isWide = useWide();
  const navigate = useNavigate();
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  const box = (ids: string[], label: string) => (
    <label className="-m-2 inline-flex size-11 items-center justify-center">
      <input
        type="checkbox"
        className="size-5 accent-paddy"
        aria-label={label}
        checked={ids.every((id) => selected!.has(id))}
        onChange={(e) => onSelect!(ids, e.target.checked)}
      />
    </label>
  );
  const cellLink = (row: T, content: ReactNode) =>
    to ? (
      <Link to={to(row)} className="font-semibold text-paddy hover:underline">
        {content}
      </Link>
    ) : (
      content
    );

  if (!isWide) {
    const at = (p: Column<T>['phone']) => columns.filter((c) => c.phone === p);
    return (
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
        {rows.map((row) => {
          const body = (
            <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                {at('title').map((c) => (
                  <div key={c.head} className="font-semibold break-words">
                    {c.cell(row)}
                  </div>
                ))}
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-soft">
                  {at(undefined).map((c) => {
                    const v = c.cell(row);
                    return v ? <div key={c.head}>{v}</div> : null;
                  })}
                </div>
              </div>
              <div className="shrink-0 space-y-1 text-right">
                {at('end').map((c) => (
                  <div key={c.head}>{c.cell(row)}</div>
                ))}
              </div>
            </div>
          );
          return (
            <li key={row.id} className="flex items-start gap-2 px-4">
              {selected && <span className="pt-3">{box([row.id], 'Pilih baris ini')}</span>}
              {to ? (
                <Link to={to(row)} className="flex min-w-0 flex-1 py-3 active:bg-field">
                  {body}
                </Link>
              ) : (
                <div className="flex min-w-0 flex-1 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-white">
      <table className="w-full text-left">
        <thead className="border-b border-line text-sm text-soft">
          <tr>
            {selected && (
              <th className="w-12 py-2 pl-4">
                {box(
                  rows.map((r) => r.id),
                  'Pilih semua di halaman ini',
                )}
              </th>
            )}
            {columns.map((c) => (
              <th
                key={c.head}
                className={`px-4 py-3 font-medium whitespace-nowrap ${c.right ? 'text-right' : ''} ${sizes(c)}`}
              >
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={`border-b border-line last:border-0 ${to ? 'cursor-pointer hover:bg-field' : ''} ${selected?.has(row.id) ? 'bg-paddy-soft/60' : ''}`}
              onClick={(e) => {
                // Pintasan untuk tetikus; keyboard memakai tautan di kolom pertama.
                if (to && !(e.target as HTMLElement).closest('a,button,input,label,select'))
                  void navigate(to(row));
              }}
            >
              {selected && (
                <td className="py-2 pl-4 align-top">{box([row.id], 'Pilih baris ini')}</td>
              )}
              {columns.map((c, i) => (
                <td
                  key={c.head}
                  className={`px-4 py-3 align-top ${c.right ? 'text-right whitespace-nowrap' : ''} ${sizes(c)}`}
                >
                  {i === 0 ? cellLink(row, c.cell(row)) : c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Tabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="mb-4 flex flex-wrap gap-x-5 border-b border-line"
    >
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`-mb-px min-h-11 border-b-2 font-medium ${value === v ? 'border-paddy text-paddy' : 'border-transparent text-soft hover:text-ink'}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/* ---------- Formulir ---------- */

export type Values = Record<string, string | boolean>;
const Bad = createContext<string[]>([]);
export const inputClass =
  'block min-h-11 w-full rounded-lg border border-edge bg-white px-3 text-base aria-invalid:border-2 aria-invalid:border-stop disabled:bg-field';

/** Mengumpulkan semua kolom bernama lalu menandai kolom yang ditolak API. */
export function Form({
  onSubmit,
  error,
  busy,
  submit,
  onCancel,
  children,
}: {
  onSubmit: (values: Values) => void;
  error: Error | null;
  busy: boolean;
  submit: string;
  onCancel?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (error) ref.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
  }, [error]);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const form = e.currentTarget;
    const values: Values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    for (const box of form.querySelectorAll<HTMLInputElement>('input[type=checkbox][name]'))
      values[box.name] = box.checked;
    onSubmit(values);
  };
  return (
    <form ref={ref} onSubmit={send} className="space-y-5">
      <Bad value={error instanceof ApiError ? error.fields : []}>{children}</Bad>
      <Problem error={error} />
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" busy={busy}>
          {submit}
        </Button>
        {onCancel && (
          <Button look="plain" onClick={onCancel}>
            Batal
          </Button>
        )}
      </div>
    </form>
  );
}
export const Columns = ({ children }: { children: ReactNode }) => (
  <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{children}</div>
);

function Field({
  label,
  hint,
  name,
  required,
  children,
}: {
  label: string;
  hint?: string | undefined;
  name: string;
  required?: boolean | undefined;
  children: (p: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const bad = useContext(Bad).includes(name);
  const note = bad ? `Periksa lagi isian ini.${hint ? ` ${hint}` : ''}` : hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
        {!required && <span className="font-normal text-soft"> (opsional)</span>}
      </label>
      {children({ id, 'aria-invalid': bad, 'aria-describedby': note ? `${id}-n` : undefined })}
      {note && (
        <p id={`${id}-n`} className={`mt-1 text-sm ${bad ? 'text-stop' : 'text-soft'}`}>
          {note}
        </p>
      )}
    </div>
  );
}
type Named = { label: string; name: string; hint?: string | undefined };
export const Input = ({ label, hint, name, ...rest }: Named & ComponentProps<'input'>) => (
  <Field label={label} hint={hint} name={name} required={rest.required}>
    {(p) => <input autoComplete="off" {...rest} {...p} name={name} className={inputClass} />}
  </Field>
);
/** Angka utuh. Bukan type="number", yang nilainya berubah saat roda tetikus diputar. */
export const NumberInput = (props: Named & ComponentProps<'input'>) => (
  <Input {...props} inputMode="numeric" pattern="[0-9]*" title="Angka saja, tanpa titik" />
);
export const TextArea = ({ label, hint, name, ...rest }: Named & ComponentProps<'textarea'>) => (
  <Field label={label} hint={hint} name={name} required={rest.required}>
    {(p) => <textarea rows={3} {...rest} {...p} name={name} className={`${inputClass} py-2`} />}
  </Field>
);
export const Select = ({
  label,
  hint,
  name,
  options,
  blank,
  ...rest
}: Named & ComponentProps<'select'> & { options: [string, string][]; blank?: string }) => (
  <Field label={label} hint={hint} name={name} required={rest.required}>
    {(p) => (
      <select {...rest} {...p} name={name} className={inputClass}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    )}
  </Field>
);
export const Check = ({
  label,
  name,
  defaultChecked,
}: {
  label: string;
  name: string;
  defaultChecked?: boolean;
}) => (
  <label className="flex min-h-11 items-center gap-3 font-medium">
    <input
      type="checkbox"
      name={name}
      defaultChecked={defaultChecked}
      className="size-5 accent-paddy"
    />{' '}
    {label}
  </label>
);
export const labels = <K extends string>(map: Record<K, string>) =>
  Object.entries(map) as [K, string][];

export interface Choice {
  id: string;
  label: string;
  hint?: string | null;
}
/** Kotak pilihan dengan pencarian, untuk daftar yang terlalu panjang bagi <select>. */
export function Combo({
  label,
  name,
  hint,
  required,
  choices,
  onSearch,
  start,
  placeholder,
}: Named & {
  required?: boolean;
  choices: Choice[];
  onSearch?: (text: string) => void;
  start?: Choice;
  placeholder?: string;
}) {
  const [picked, setPicked] = useState<Choice | null>(start ?? null);
  const [text, setText] = useState(start?.label ?? '');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const listId = useId();
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (
    onSearch || picked
      ? choices
      : choices.filter((c) => {
          const s = `${c.label} ${c.hint ?? ''}`.toLowerCase();
          return words.every((w) => s.includes(w));
        })
  ).slice(0, 50);
  const pick = (c: Choice) => {
    setPicked(c);
    setText(c.label);
    setOpen(false);
  };
  return (
    <Field label={label} hint={hint} name={name} required={required}>
      {(p) => (
        <div className="relative">
          <input type="hidden" name={name} value={picked?.id ?? ''} />
          <input
            {...p}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && found[at] ? `${listId}-${at}` : undefined}
            autoComplete="off"
            required={required}
            placeholder={placeholder}
            value={text}
            className={inputClass}
            ref={(el) => {
              el?.setCustomValidity(text && !picked ? 'Pilih salah satu dari daftar' : '');
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(e) => {
              setText(e.target.value);
              setPicked(null);
              setAt(0);
              setOpen(true);
              onSearch?.(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setOpen(true);
                setAt((i) =>
                  Math.max(0, Math.min(found.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))),
                );
              } else if (e.key === 'Enter' && open && found[at]) {
                e.preventDefault();
                pick(found[at]);
              } else if (e.key === 'Escape' && open) {
                e.preventDefault();
                setOpen(false);
              }
            }}
          />
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            hidden={!open}
            className="absolute inset-x-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-edge bg-white py-1 shadow-lg"
          >
            {found.map((c, i) => (
              <li
                key={c.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === at}
                ref={(el) => {
                  if (el && i === at && open) el.scrollIntoView({ block: 'nearest' });
                }}
                // mousedown, bukan click: harus lebih dulu dari blur.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(c);
                }}
                className={`cursor-pointer px-3 py-2 ${i === at ? 'bg-paddy-soft' : 'hover:bg-field'}`}
              >
                {c.label}
                {c.hint && <span className="block text-sm text-soft">{c.hint}</span>}
              </li>
            ))}
            {found.length === 0 && (
              <li role="option" aria-selected={false} aria-disabled className="px-3 py-2 text-soft">
                Tidak ada yang cocok
              </li>
            )}
          </ul>
        </div>
      )}
    </Field>
  );
}

/** <dialog> bawaan browser: Escape dan fokus sudah ditangani. Isi dibuat ulang tiap dibuka. */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    if (!el.open) {
      opener.current = document.activeElement;
      el.showModal();
    }
    // Setelah menyimpan, dialog dilepas React tanpa close(), jadi fokus dikembalikan sendiri.
    return () => {
      const from = opener.current;
      const to =
        from?.isConnected && from !== document.body ? from : document.getElementById('isi');
      (to as HTMLElement | null)?.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      className="m-auto w-[min(36rem,calc(100vw-1.5rem))] rounded-xl bg-white p-5 text-ink shadow-2xl md:p-7"
    >
      <h2 id={id} className="mb-5 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

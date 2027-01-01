import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { getUniversityInfo } from '../data/universityInfo';
import { searchNames } from '../utils/nameSearch';
import { UniversityLogo } from './UniversityLogo';

interface SearchSelectProps {
  kind: 'university' | 'department';
  /** Names the field for screen readers. */
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder?: string;
  /** Adds a first entry that clears the choice, such as "All universities". */
  emptyOption?: string;
  /** Offers what was typed when it is not in the list. */
  onOther?: (typed: string) => void;
  required?: boolean;
  className?: string;
  /** What a department is called at this university, when it is called something else. */
  noun?: 'department' | 'faculty';
  /** A second line under a name. It can be searched for as well: "DVM" finds Veterinary Science. */
  note?: (name: string) => string;
}

const shortOf = (name: string) => getUniversityInfo(name)?.short || '';

/** A list of names with a search box on top. It opens over the page, so nothing around it can cut it off. */
export const SearchSelect: React.FC<SearchSelectProps> = ({
  kind, noun, note, label, value, options, onChange, placeholder = `Choose your ${noun || kind}`, emptyOption, onOther, required, className = '',
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();

  const found = useMemo(() => (open ? searchNames(options, query, kind === 'university' ? shortOf : note) : []), [open, options, query, kind, note]);
  const typed = query.trim();
  const rows: Array<{ key: string; text: string; choose: () => void; other?: boolean }> = [
    ...(emptyOption && !typed ? [{ key: '', text: emptyOption, choose: () => onChange('') }] : []),
    ...found.map((name) => ({ key: name, text: name, choose: () => onChange(name) })),
    ...(onOther ? [{ key: '+', text: typed ? `Not listed? Use “${typed}”` : `My ${noun || kind} is not in this list`, choose: () => onOther(typed), other: true }] : []),
  ];

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    const page = document.documentElement;
    const before = page.style.overflow;
    page.style.overflow = 'hidden';
    list.current?.querySelector('[data-chosen]')?.scrollIntoView({ block: 'center' });
    return () => {
      page.style.overflow = before;
    };
  }, [open]);

  const close = () => dialog.current?.close();
  const pick = (row?: (typeof rows)[number]) => {
    if (!row) return;
    row.choose();
    close();
  };
  const move = (to: number) => {
    const next = Math.max(0, Math.min(rows.length - 1, to));
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  };
  const handleKeys = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(active + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter') {
      // Enter picks the name. It must not send the form behind this list.
      e.preventDefault();
      pick(rows[active]);
    }
  };

  const shown = value === 'OTHER' ? 'Not in the list' : value;

  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${shown || placeholder}`}
        onClick={() => { setQuery(''); setActive(0); setOpen(true); }}
        className={`account-input search-select ${className}`}
      >
        <span className={`truncate ${shown ? '' : 'text-slate-500'}`}>{shown || emptyOption || placeholder}</span>
        <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
      </button>
      {/* Lets the browser point here when a required choice is missing. */}
      {required && <input required value={value} onChange={() => undefined} tabIndex={-1} aria-hidden="true" className="search-select-check" />}

      {open && (
        <dialog
          ref={dialog}
          aria-label={label}
          className="search-list"
          onClose={() => setOpen(false)}
          onClick={(e) => e.target === dialog.current && close()}
        >
          <div className="search-list-box">
            <div className="flex items-center gap-2 p-3">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  autoFocus
                  type="text"
                  enterKeyHint="done"
                  autoComplete="off"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={`${id}-list`}
                  aria-activedescendant={rows[active] ? `${id}-${active}` : undefined}
                  aria-label={`Search ${kind === 'university' ? 'universities' : noun === 'faculty' ? 'faculties' : 'departments'}`}
                  placeholder={kind === 'university' ? 'Type a name, e.g. BUP or Dhaka' : noun === 'faculty' ? 'Type a name or degree, e.g. DVM' : 'Type a name, e.g. CSE or Law'}
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setActive(0); if (list.current) list.current.scrollTop = 0; }}
                  onKeyDown={handleKeys}
                  className="account-input account-input-icon text-base"
                />
              </div>
              <button type="button" onClick={close} aria-label="Close" className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            {typed && found.length === 0 && <p role="status" className="px-5 pb-3 text-base text-slate-600">No {noun || kind} matches “{typed}”.</p>}
            <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="search-list-rows">
              {rows.map((row, index) => {
                const chosen = row.key === value;
                return (
                  <li
                    key={row.key}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={chosen}
                    data-chosen={chosen || undefined}
                    data-active={index === active || undefined}
                    onClick={() => pick(row)}
                  >
                    {row.other ? (
                      <span className="w-9 h-9 shrink-0 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center"><Plus className="w-5 h-5" /></span>
                    ) : kind === 'university' && row.key ? <UniversityLogo name={row.key} size="sm" /> : null}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug">{row.text}</span>
                      {kind === 'university' && !row.other && shortOf(row.key) && <span className="block text-sm text-slate-500">{shortOf(row.key)}</span>}
                      {note && !row.other && note(row.key) && <span className="block text-sm text-slate-500">{note(row.key)}</span>}
                    </span>
                    {chosen && <Check className="w-5 h-5 shrink-0 text-blue-700" aria-hidden="true" />}
                  </li>
                );
              })}
            </ul>
          </div>
        </dialog>
      )}
    </div>
  );
};

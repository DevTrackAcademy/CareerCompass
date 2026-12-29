'use client';

import { useId, useRef, useState } from 'react';
import { MAX_ROLE_LENGTH, MAX_ROLES } from '@/src/lib/career-roles';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container dark:focus-visible:ring-offset-dark-surface-container';
const outline = 'border-2 border-light-outline dark:border-dark-outline';
const muted = 'text-light-on-surface-muted dark:text-dark-on-surface-muted';

/**
 * A text field with suggestions, and the career roles chosen so far. The list opens above the field: there it is neither
 * under the keyboard of a phone nor below the end of the page. The page keeps the choice.
 */
export function RoleInput({ text, onText, suggestions, roles, onAdd, onRemove, message, problem, disabled }) {
  const id = useId();
  const input = useRef(null);
  const chosen = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const options = isOpen ? suggestions : [];

  const close = () => {
    setIsOpen(false);
    setActive(-1);
  };
  const add = (name) => {
    onAdd(name);
    close();
  };

  const handleKeyDown = (event) => {
    // While a word is still being composed, as on an Indian or East Asian keyboard, the keys belong to that.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (options[active] || text.trim()) add(options[active]?.name ?? text);
    } else if (event.key === 'Escape') {
      close();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestions.length > 0) {
      event.preventDefault();
      setIsOpen(true);
      const count = suggestions.length;
      setActive((now) => (event.key === 'ArrowDown' ? (now + 1) % count : (now <= 0 ? count : now) - 1));
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <label htmlFor={`${id}-input`} className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
          Suggest another career role (optional)
        </label>
        <span className={`font-mono text-[11px] tabular-nums ${muted}`} aria-hidden="true">
          {[...text].length}/{MAX_ROLE_LENGTH}
        </span>
      </div>

      <div className="flex items-stretch gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            ref={input}
            id={`${id}-input`}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={options.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={options[active] ? `${id}-${active}` : undefined}
            aria-describedby={`${id}-hint ${id}-status`}
            aria-invalid={Boolean(problem)}
            autoComplete="off"
            enterKeyHint="done"
            maxLength={MAX_ROLE_LENGTH}
            disabled={disabled}
            value={text}
            placeholder="For example Data Analyst"
            onChange={(event) => {
              onText(event.target.value);
              setIsOpen(true);
              setActive(-1);
            }}
            onKeyDown={handleKeyDown}
            onBlur={close}
            // 16 px on phones: an iPhone zooms into fields with smaller text.
            className={`dta-input w-full h-11 px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-muted dark:placeholder:text-dark-on-surface-muted ${outline} font-body text-[16px] sm:text-[14px] ${focusRing}`}
          />
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label="Career role suggestions"
            hidden={options.length === 0}
            // Keeps the focus in the field, so that the list does not close before the click arrives.
            onMouseDown={(event) => event.preventDefault()}
            className={`absolute bottom-full left-0 right-0 z-20 mb-1.5 rounded-lg overflow-hidden bg-light-surface-container dark:bg-dark-surface-container-high ${outline} dta-shadow-md`}
          >
            {options.map(({ name, isDirection }, i) => (
              <li
                key={name}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                onClick={() => add(name)}
                className={`min-h-10 px-3 py-1.5 flex flex-wrap items-center content-center justify-between gap-x-3 cursor-pointer font-body text-[14px] leading-snug text-light-on-surface dark:text-dark-on-surface ${
                  i === active ? 'bg-light-primary-container dark:bg-dark-primary-container' : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                }`}
              >
                <span className="min-w-0 break-words">{name}</span>
                {isDirection && <span className={`shrink-0 font-mono text-[11px] ${i === active ? '' : muted}`}>listed above</span>}
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          disabled={disabled || !text.trim()}
          // The field keeps the focus, and a phone its keyboard, for the next role.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => add(text)}
          className={`dta-press shrink-0 h-11 px-4 inline-flex items-center gap-1 rounded-full ${outline} font-label text-label-lg disabled:cursor-not-allowed disabled:shadow-none ${focusRing} ${
            text.trim()
              ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary dta-shadow-sm'
              : `bg-light-surface-container-low dark:bg-dark-surface-container-low ${muted}`
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          Add
        </button>
      </div>

      <p id={`${id}-hint`} className={`font-body text-[12.5px] leading-snug ${muted}`}>
        Pick a suggestion or type your own. Up to {MAX_ROLES} roles with {MAX_ROLE_LENGTH} characters each.
      </p>
      <p
        id={`${id}-status`}
        role="status"
        className={`flex items-start gap-1.5 font-body text-[12.5px] leading-snug empty:hidden text-light-on-surface dark:text-dark-on-surface ${problem ? 'font-bold' : ''}`}
      >
        {problem && (
          <span className="material-symbols-outlined text-[16px] text-light-error dark:text-dark-error" aria-hidden="true">
            error
          </span>
        )}
        {problem || message}
      </p>
      <span role="status" className="sr-only">
        {options.length > 0 && `${options.length} ${options.length === 1 ? 'suggestion' : 'suggestions'}`}
      </span>

      {roles.length > 0 && (
        <ul ref={chosen} tabIndex={-1} aria-label="Career roles you suggest" className="flex flex-wrap gap-1.5 focus:outline-none">
          {roles.map((role) => (
            <li
              key={role}
              className={`max-w-full inline-flex items-center rounded-lg bg-light-primary-container dark:bg-dark-primary-container ${outline}`}
            >
              <span className="min-w-0 pl-2.5 py-1 font-title text-[13px] leading-tight break-words text-light-on-primary-container dark:text-dark-on-primary-container">{role}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${role}`}
                onClick={() => {
                  onRemove(role);
                  // The button goes away, and with the last role the whole list.
                  (roles.length > 1 ? chosen : input).current?.focus();
                }}
                className={`shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-md text-light-on-primary-container dark:text-dark-on-primary-container ${focusRing}`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  close
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

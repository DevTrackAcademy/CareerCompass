'use client';

import { useId, useState } from 'react';
import { findChoices, MAX_MATCHES } from '@/src/lib/institutions';
import { IconInput } from './AuthForm';

export const NOT_LISTED = { label: 'My college is not in this list' };

const muted = 'text-light-on-surface-muted dark:text-dark-on-surface-muted';

/**
 * A text field that finds a college while the student types. `choices` come from allChoices, `value` is the chosen one,
 * NOT_LISTED, or null while nothing is chosen. NOT_LISTED always stands at the end of the list.
 */
export function CollegeInput({ choices, value, onChange, describedBy }) {
  const id = useId();
  const [text, setText] = useState(value?.label ?? '');
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Before the first letter, and after a choice is made, it shows the beginning of the whole list.
  const found = text && !value ? findChoices(choices, text) : choices;
  const options = isOpen ? [...found.slice(0, MAX_MATCHES), NOT_LISTED] : [];
  const status = found.length > MAX_MATCHES ? `The first ${MAX_MATCHES} of ${found.length} colleges. Type more letters to find yours.` : `${found.length === 0 ? 'No college' : found.length === 1 ? '1 college' : `${found.length} colleges`} found.`;

  const close = () => {
    setIsOpen(false);
    setActive(-1);
  };
  const choose = (choice) => {
    setText(choice.label);
    onChange(choice);
    close();
  };

  const handleKeyDown = (event) => {
    // While a word is still being composed, as on an Indian keyboard, the keys belong to that.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && options[active]) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      const count = options.length;
      setActive((now) => (event.key === 'ArrowDown' ? (now + 1) % count : (now <= 0 ? count : now) - 1));
    }
  };

  return (
    <div className="relative">
      <IconInput
        icon="account_balance"
        id="college"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={`${id}-list`}
        aria-activedescendant={options[active] ? `${id}-${active}` : undefined}
        aria-describedby={[`${id}-hint`, describedBy].filter(Boolean).join(' ')}
        autoComplete="off"
        maxLength={200}
        required
        placeholder="Type its name, for example JNTU"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onChange(null);
          setIsOpen(true);
          setActive(-1);
        }}
        // The next letter then replaces the earlier choice.
        onFocus={(event) => event.target.select()}
        onClick={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={close}
      />
      <div
        hidden={!isOpen}
        // Keeps the focus in the field, so that the list does not close before the click arrives.
        onMouseDown={(event) => event.preventDefault()}
        className="absolute top-full left-0 right-0 z-20 mt-1.5 rounded-lg overflow-hidden bg-light-surface-container dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
      >
        <p role="status" className={`px-3 py-1.5 border-b-2 border-light-outline-subtle dark:border-dark-outline-subtle font-body text-[12px] leading-snug ${muted}`}>
          {isOpen && status}
        </p>
        <ul id={`${id}-list`} role="listbox" aria-label="Colleges" className="max-h-72 overflow-y-auto scroll-pb-12">
          {options.map((option, i) => (
            <li
              key={option.id ?? option.label}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              ref={i === active ? (node) => node?.scrollIntoView({ block: 'nearest' }) : undefined}
              onClick={() => choose(option)}
              className={`min-h-10 px-3 py-1.5 flex flex-col justify-center cursor-pointer font-body text-[13.5px] leading-snug text-light-on-surface dark:text-dark-on-surface ${
                // It stays in sight while the others scroll.
                option === NOT_LISTED ? 'sticky bottom-0 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle font-bold' : ''
              } ${
                i === active
                  ? 'bg-light-primary-container dark:bg-dark-primary-container'
                  : 'bg-light-surface-container dark:bg-dark-surface-container-high hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
              }`}
            >
              <span className="wrap-anywhere">{option.name ?? option.label}</span>
              {option.name && (
                <span className={`text-[12px] ${i === active ? '' : muted}`}>
                  {[option.city, option.state].filter(Boolean).join(', ')}
                  {option.id && ' • on DevTrack'}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <span id={`${id}-hint`} className="sr-only">
        Suggestions appear while you type. Choose one with the arrow keys and Enter.
      </span>
    </div>
  );
}

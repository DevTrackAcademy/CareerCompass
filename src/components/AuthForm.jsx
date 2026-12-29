'use client';

import { useState } from 'react';

/** The parts that the forms share. */

const iconClass =
  'material-symbols-outlined text-[18px] text-light-on-surface-muted dark:text-dark-on-surface-muted group-focus-within:text-light-primary dark:group-focus-within:text-dark-primary group-focus-within:-translate-x-[1px] group-focus-within:-translate-y-[1px] transition-all duration-150 absolute left-3.5 z-10 pointer-events-none';
export const inputClass =
  'dta-input w-full pl-11 py-2.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-muted dark:placeholder:text-dark-on-surface-muted border-2 border-light-outline dark:border-dark-outline dta-shadow-sm font-body text-[14px] leading-5 focus:outline-none focus:ring-0 focus:border-light-primary dark:focus:border-dark-primary';
export const labelClass = 'font-label text-[13px] font-bold text-light-on-surface dark:text-dark-on-surface';

/**
 * Reads the values from the form itself, so that text typed or filled in before the page became interactive counts.
 * The inputs have no `name`, so a form sent before then cannot put a password in the address bar.
 */
export const readCredentials = (form) => ({
  email: form.elements.email.value,
  password: form.elements.password.value,
});

/** A text field with an icon. */
export function IconInput({ icon, ...props }) {
  return (
    <div className="group relative flex items-center">
      <span className={iconClass} aria-hidden="true">
        {icon}
      </span>
      <input className={`${inputClass} pr-3.5`} {...props} />
    </div>
  );
}

export const EmailInput = (props) => <IconInput icon="mail" id="email" type="email" placeholder="you@example.com" inputMode="email" autoComplete="email" required {...props} />;

export const NameInput = (props) => <IconInput icon="person" id="name" type="text" placeholder="Your full name" autoComplete="name" maxLength={100} required {...props} />;

/** For the 6-digit code from an email. Phones offer to fill it in. */
export const CodeInput = (props) => <IconInput icon="pin" id="code" type="text" placeholder="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required {...props} />;

/** A label above its field. */
export function Field({ id, label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
    </div>
  );
}

export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="group relative flex items-center">
      <span className={iconClass} aria-hidden="true">
        lock
      </span>
      <input id="password" type={visible ? 'text' : 'password'} required className={`${inputClass} pr-11`} {...props} />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2.5 z-10 inline-flex items-center justify-center w-8 h-8 rounded-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface group-focus-within:-translate-x-[1px] group-focus-within:-translate-y-[1px] transition-all duration-150 cursor-pointer"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {visible ? 'visibility_off' : 'visibility'}
        </span>
      </button>
    </div>
  );
}

export function FormError({ error }) {
  if (!error.message) return null;
  return (
    <div
      key={error.count}
      id="form-error"
      role="alert"
      className="dta-nudge flex items-center gap-2 px-3 py-2 rounded-md bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error border-2 border-light-outline dark:border-dark-outline"
    >
      <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
        error
      </span>
      <span className="min-w-0 wrap-anywhere font-body text-[13px] leading-snug">{error.message}</span>
    </div>
  );
}

export function SubmitButton({ pending, label, pendingLabel }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="group dta-press w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-outline dark:focus-visible:outline-dark-outline disabled:opacity-60 disabled:cursor-wait"
    >
      <span className="font-label text-label-lg">{pending ? pendingLabel : label}</span>
      <span
        className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:translate-x-1"
        aria-hidden="true"
      >
        arrow_forward
      </span>
    </button>
  );
}

export const textLinkClass =
  'font-label text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface underline decoration-2 underline-offset-4 hover:text-light-primary-text dark:hover:text-dark-primary transition-colors duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-wait';

export function Notice({ children }) {
  return (
    <div
      role="status"
      className="dta-save-pop flex items-center gap-2 px-3 py-2 rounded-md bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-2 border-light-outline dark:border-dark-outline"
    >
      <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
        info
      </span>
      <span className="min-w-0 wrap-anywhere font-body text-[13px] leading-snug">{children}</span>
    </div>
  );
}

const LOGOS = {
  google: (
    <svg viewBox="0 0 48 48" className="w-[18px] h-[18px] shrink-0" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.7 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
      <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.2.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
    </svg>
  ),
  github: (
    <svg viewBox="0 0 16 16" className="w-[18px] h-[18px] shrink-0 fill-current" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  ),
};

export const UnfinishedLogin = () => <Notice>The login was cancelled or not finished. Nothing was saved. You can try again, or use a code sent to your email.</Notice>;

/** For students only: the server refuses these logins for staff and Super Admins. `onChoose` gets "google" or "github". */
export function SocialButtons({ pending, onChoose }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="flex-1 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle" />
        <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">or continue with</span>
        <span className="flex-1 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {Object.entries({ google: 'Google', github: 'GitHub' }).map(([id, name]) => (
          <button
            key={id}
            type="button"
            disabled={pending}
            onClick={() => onChoose(id)}
            aria-label={`Continue with ${name}`}
            className="dta-press inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-sm font-label text-label-lg disabled:opacity-60 disabled:cursor-wait"
          >
            {LOGOS[id]}
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

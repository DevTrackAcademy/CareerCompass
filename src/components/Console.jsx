'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { call } from '@/src/lib/api-client';
import { ROLE_NAMES, STAFF_PERMISSIONS } from '@/src/lib/roles';
import { FormError, labelClass, Notice, textLinkClass } from './AuthForm';
import { BrandMark } from './BrandMark';
import { LogoutButton } from './LogoutButton';
import { ThemeToggle } from './ThemeToggle';

/** The parts that the Super Admin and staff pages share. The server checks every action again. */

export const mutedClass = 'font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted';

/** `back` is the text of a link to the start page, for the pages below it. */
export function ConsolePage({ home, title, text, back, children }) {
  return (
    <div className="dta-page-transition min-h-screen flex flex-col">
      <header className="w-full border-b-2 border-light-outline dark:border-dark-outline">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-md">
          <BrandMark to={home} size="sm" hideSubtitleOnMobile />
          <div className="flex items-center gap-gutter-sm">
            <ThemeToggle />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-6 flex flex-col gap-5">
        {back && (
          <Link href={home} className={`${textLinkClass} self-start`}>
            {back}
          </Link>
        )}
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-display-md-mobile md:text-[34px] md:leading-[1.1] text-light-on-surface dark:text-dark-on-surface break-words">{title}</h1>
          <p className={mutedClass}>{text}</p>
        </div>
        {children}
      </main>
    </div>
  );
}

export function Card({ title, text, children }) {
  return (
    <section className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 md:p-5 dta-shadow-md flex flex-col gap-3 min-w-0">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">{title}</h2>
        {text && <p className={mutedClass}>{text}</p>}
      </div>
      {children}
    </section>
  );
}

export function List({ empty, children }) {
  if (children.length === 0) return <p className={mutedClass}>{empty}</p>;
  return <ul className="flex flex-col divide-y-2 divide-light-outline-subtle dark:divide-dark-outline-subtle">{children}</ul>;
}

/** One person, college or invitation: facts on the left, buttons on the right, one below the other on a phone. */
export function Item({ title, badge, lines, children }) {
  return (
    <li className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
      <div className="min-w-0 flex flex-col gap-0.5">
        <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface break-words">
          {title}
          {badge && (
            <span className="ml-2 inline-flex align-middle px-2 py-0.5 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline font-label text-[11px]">
              {badge}
            </span>
          )}
        </p>
        {lines.filter(Boolean).map((line, i) => (
          <p key={i} className={`${mutedClass} break-words`}>
            {line}
          </p>
        ))}
      </div>
      <div className="shrink-0 flex flex-wrap gap-2 sm:justify-end">{children}</div>
    </li>
  );
}

const buttonClass =
  'dta-press inline-flex items-center justify-center px-4 py-1.5 rounded-full border-2 border-light-outline dark:border-dark-outline dta-shadow-sm font-label text-label-sm disabled:opacity-60 disabled:cursor-wait';
const COLORS = {
  main: 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary',
  plain: 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface',
  danger: 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error',
};

export const Button = ({ color = 'plain', className = '', ...props }) => <button type="button" className={`${buttonClass} ${COLORS[color]} ${className}`} {...props} />;

/** Sends one change at a time and then shows the new state of the page. */
export function useChange() {
  const router = useRouter();
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState({ message: null, count: 0 });
  const change = async (method, path, body) => {
    if (running.current) return null;
    running.current = true;
    setPending(true);
    setError((current) => ({ ...current, message: null }));
    const reply = await call(method, path, body);
    running.current = false;
    setPending(false);
    if (reply.error) setError(({ count }) => ({ message: reply.error.message, count: count + 1 }));
    else router.refresh();
    return reply.data ?? null;
  };
  return { change, pending, error };
}

/** A button for one change. With `confirm` the first press only asks. */
export function ChangeButton({ method = 'PATCH', path, body, confirm, color, children }) {
  const { change, pending, error } = useChange();
  const [asking, setAsking] = useState(false);
  const send = () => {
    setAsking(false);
    change(method, path, body);
  };
  return (
    <div className="flex flex-col gap-1.5 sm:items-end">
      {asking ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <span className="font-body text-[13px]">{confirm}</span>
          <Button color={color} onClick={send}>
            Yes
          </Button>
          <Button onClick={() => setAsking(false)}>No</Button>
        </div>
      ) : (
        <Button color={color} disabled={pending} onClick={() => (confirm ? setAsking(true) : send())}>
          {pending ? 'Saving…' : children}
        </Button>
      )}
      <FormError error={error} />
    </div>
  );
}

export function PermissionBoxes({ value, onChange, disabled }) {
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className={`${labelClass} pb-1`}>What may this person do?</legend>
      {STAFF_PERMISSIONS.map(({ id, label, text }) => (
        <label key={id} className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={value.includes(id)}
            onChange={(e) => onChange(e.target.checked ? [...value, id] : value.filter((other) => other !== id))}
            className="mt-0.5 w-4.5 h-4.5 shrink-0 accent-light-primary cursor-pointer"
          />
          <span className="font-body text-[13px] leading-snug">
            <strong>{label}</strong>
            <br />
            <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">{text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** The link of a new invitation. It is shown once, because only a fingerprint of it is stored. */
export function InvitationLink({ link, email }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // The browser can refuse. The link can still be selected by hand.
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <Notice>Send this link to {email} yourself. It is shown only once, works for 72 hours, and only for this person.</Notice>
      <input readOnly value={link} aria-label="Invitation link" onFocus={(e) => e.target.select()} className="w-full px-3 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline font-mono text-[12px]" />
      <Button className="self-start" onClick={copy}>
        {copied ? 'Copied' : 'Copy link'}
      </Button>
    </div>
  );
}

export const InvitationList = ({ invitations }) => (
  <List empty="There are no open invitations.">
    {invitations.map(({ id, name, email, role, collegeName, expired }) => (
      <Item key={id} title={name} badge={expired ? 'Expired' : null} lines={[email, collegeName ?? ROLE_NAMES[role]]}>
        <ChangeButton method="DELETE" path={`/invitations/${id}`} color="danger" confirm="Withdraw it?">
          Withdraw
        </ChangeButton>
      </Item>
    ))}
  </List>
);

/** Suspends someone, or lets them back in. */
export const SuspendButton = ({ path, status, name }) =>
  status === 'active' ? (
    <ChangeButton path={path} body={{ status: 'suspended' }} color="danger" confirm={`Suspend ${name}?`}>
      Suspend
    </ChangeButton>
  ) : (
    <ChangeButton path={path} body={{ status: 'active' }} color="main">
      Reinstate
    </ChangeButton>
  );

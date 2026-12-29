'use client';

import { logOut } from '@/src/lib/auth-client';
import { useAuthAction } from '@/src/lib/useAuthAction';

export function LogoutButton() {
  const { run, pending, error } = useAuthAction(logOut, '/');
  return (
    <div className="shrink-0 flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => run()}
        disabled={pending}
        className="dta-press shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error border-2 border-light-outline dark:border-dark-outline dta-shadow-sm disabled:opacity-60 disabled:cursor-wait"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          logout
        </span>
        <span className="font-label text-label-sm">{pending ? 'Logging out…' : 'Logout'}</span>
      </button>
      {error.message && (
        <span role="alert" className="font-body text-[12px]">
          {error.message}
        </span>
      )}
    </div>
  );
}

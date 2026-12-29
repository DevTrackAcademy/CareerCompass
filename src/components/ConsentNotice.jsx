/** The consent notice with its mandatory checkbox, never ticked in advance. `notice` comes from src/server/people/consent.js. */
export function ConsentNotice({ notice, onChange, describedBy }) {
  return (
    <label className="flex items-start gap-3 p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline cursor-pointer">
      <input id="accepted" type="checkbox" required onChange={onChange} aria-describedby={describedBy} className="mt-1 w-5 h-5 shrink-0 accent-light-primary cursor-pointer" />
      <span className="font-body text-[13px] leading-snug">{notice.text}</span>
    </label>
  );
}

export const NOT_ACCEPTED = 'Please confirm the notice first.';

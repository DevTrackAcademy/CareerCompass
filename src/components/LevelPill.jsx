/** The engine's five levels of interest. */
export const LEVELS = {
  higher: {
    label: 'Higher interest',
    icon: 'trending_up',
    badge:
      'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-outline dark:border-dark-outline',
  },
  middle: {
    label: 'In the middle',
    icon: 'horizontal_rule',
    badge:
      'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-light-outline dark:border-dark-outline',
  },
  lower: {
    label: 'Lower interest',
    icon: 'south_east',
    badge:
      'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-muted dark:text-dark-on-surface-muted border-light-outline-subtle dark:border-dark-outline-subtle',
  },
  mixed: {
    label: 'Mixed answers',
    icon: 'balance',
    badge:
      'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary border-light-outline dark:border-dark-outline',
  },
  none: {
    label: 'No answer yet',
    icon: 'help_outline',
    badge:
      'bg-transparent text-light-on-surface-muted dark:text-dark-on-surface-muted border-dashed border-light-outline dark:border-dark-outline',
  },
};

export const LevelPill = ({ level }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border font-label whitespace-nowrap px-2 py-0.5 text-[10.5px] ${LEVELS[level].badge}`}
  >
    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
      {LEVELS[level].icon}
    </span>
    <span>{LEVELS[level].label}</span>
  </span>
);

/** Icon of each career, by the engine's career ID. Names and texts come from the result. */
const ICONS = {
  'frontend-engineer': 'web',
  'backend-engineer': 'dns',
  'full-stack-engineer': 'layers',
  'ai-engineer': 'auto_awesome',
  'ml-engineer': 'model_training',
  'data-engineer': 'database',
  'cloud-engineer': 'cloud',
  cybersecurity: 'shield',
  'qa-testing': 'verified',
  'embedded-iot': 'memory',
  'systems-programmer': 'terminal',
  'systems-architect': 'hub',
  'product-management': 'strategy',
  'ui-ux-design': 'palette',
  'devops-platform': 'settings_suggest',
  'mobile-engineering': 'smartphone',
};

/** All careers have the same colour, so that none looks recommended. */
const colorClass = 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface';

export const careerLook = (id) => ({ icon: ICONS[id] ?? 'explore', colorClass });

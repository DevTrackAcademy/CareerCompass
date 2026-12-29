/** Icon and colour of each career, by the engine's career ID. Names and texts come from the result. */
const COLORS = {
  primary: 'bg-light-primary text-light-on-primary',
  secondary: 'bg-light-secondary text-light-on-secondary',
  tertiary: 'bg-light-tertiary text-light-on-tertiary',
  milestone: 'bg-light-milestone text-light-on-milestone',
};

const LOOKS = {
  'frontend-engineer': ['web', 'milestone'],
  'backend-engineer': ['dns', 'primary'],
  'full-stack-engineer': ['layers', 'tertiary'],
  'ai-engineer': ['auto_awesome', 'tertiary'],
  'ml-engineer': ['model_training', 'tertiary'],
  'data-engineer': ['database', 'secondary'],
  'cloud-engineer': ['cloud', 'secondary'],
  cybersecurity: ['shield', 'primary'],
  'qa-testing': ['verified', 'milestone'],
  'embedded-iot': ['memory', 'secondary'],
  'systems-programmer': ['terminal', 'primary'],
  'systems-architect': ['hub', 'secondary'],
  'product-management': ['strategy', 'milestone'],
  'ui-ux-design': ['palette', 'milestone'],
  'devops-platform': ['settings_suggest', 'secondary'],
  'mobile-engineering': ['smartphone', 'tertiary'],
};

export function careerLook(id) {
  const [icon, color] = LOOKS[id] ?? ['explore', 'milestone'];
  return { icon, colorClass: COLORS[color] };
}

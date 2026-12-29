export const THEME_KEY = 'dta-theme';

/** Applies the saved theme before the first paint. Runs in the page's <head>. */
export const THEME_SCRIPT = `try{if(localStorage.getItem('${THEME_KEY}')==='dark')document.documentElement.classList.add('dark')}catch{}`;

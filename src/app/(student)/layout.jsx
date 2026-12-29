/**
 * Pages fill the screen (--dta-screen) and scroll when their content is taller. Access is checked in each page, not here
 * (see src/server/session.js).
 */
export default function StudentLayout({ children }) {
  return <div className="[--dta-screen:100dvh]">{children}</div>;
}

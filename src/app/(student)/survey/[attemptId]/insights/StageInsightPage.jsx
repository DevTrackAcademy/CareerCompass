import Link from 'next/link';
import { BrandMark } from '@/src/components/BrandMark';
import { LevelPill } from '@/src/components/LevelPill';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { careerLook } from '@/src/lib/career-look';

const muted = 'text-light-on-surface-muted dark:text-dark-on-surface-muted';
const border = 'border-2 border-light-outline dark:border-dark-outline';
const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface';

/** With more directions than this, the evidence of each one starts closed, so that the page stays short. */
const OPEN_EVIDENCE = 2;

const HEADINGS = {
  interests: ['What draws you in so far', 'A first impression of different kinds of technology work.', 'lightbulb'],
  style: ['How you like to think and work', 'How you describe yourself. These notes never decide which directions appear.', 'psychology'],
  directions: ['Directions that are emerging', 'Where your answers point so far, and why. In alphabetical order, not ranked.', 'explore'],
  none: ['No direction stands out yet', 'That is a normal place to be. Here is what your answers say so far.', 'explore'],
};

const Icon = ({ name, className = 'text-[18px]' }) => (
  <span className={`material-symbols-outlined shrink-0 ${className}`} aria-hidden="true">
    {name}
  </span>
);

function Card({ title, icon, text, children, className = '' }) {
  return (
    <section className={`bg-light-surface-container dark:bg-dark-surface-container ${border} rounded-xl p-4 md:p-5 dta-shadow-md flex flex-col gap-3 min-w-0 ${className}`}>
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-title-lg flex items-start gap-2">
          <Icon name={icon} className="text-[20px] mt-1" />
          {title}
        </h2>
        {text && <p className={`font-body text-body-sm ${muted}`}>{text}</p>}
      </div>
      {children}
    </section>
  );
}

const Quiet = ({ children }) => <p className={`font-body text-body-sm ${muted}`}>{children}</p>;

const Facts = ({ items }) => (
  <ul className="flex flex-col gap-1.5 font-body text-body-sm">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2 min-w-0">
        <Icon name="arrow_right" className={`text-[16px] mt-0.5 ${muted}`} />
        <span className="min-w-0 break-words">{item}</span>
      </li>
    ))}
  </ul>
);

const Highlights = ({ items }) => (
  <ul className="flex flex-wrap gap-2">
    {items.map((item) => (
      <li key={item} className={`px-3 py-1.5 rounded-lg ${border} dta-shadow-sm bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-title text-[14.5px] leading-snug`}>
        {item}
      </li>
    ))}
  </ul>
);

/** When every topic has one answer, "Good to know" says so once, instead of a note at each topic. */
const allOnce = (...lists) => lists.flat().every(({ answers }) => answers === 1);

/** The engine's status of each topic. Only interests carry a level: in the other parts "higher" would wrongly sound better. */
const Topics = ({ entries, levels, notes }) => (
  <ul className="flex flex-col divide-y divide-light-outline-subtle dark:divide-dark-outline-subtle">
    {entries.map(({ name, statusText, level, note }) => (
      <li key={name} className="py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex flex-col">
          <span className="font-title text-[14.5px] leading-snug">{name}</span>
          {!levels && <span className="block font-body text-body-sm first-letter:uppercase">{statusText}</span>}
          {notes && note && <span className={`font-body text-[12.5px] leading-snug ${muted}`}>{note}</span>}
        </div>
        {levels && <LevelPill level={level} />}
      </li>
    ))}
  </ul>
);

/** The five stages, with links to the completed ones. */
function Stages({ attemptId, stages, current }) {
  return (
    <nav aria-label="Stage insights">
      <ol className="flex items-start gap-1 sm:gap-2">
        {stages.map(({ stage, status, title }) => {
          const isCurrent = stage === current;
          const words = { completed: isCurrent ? 'shown here' : 'completed', skipped: 'left out', open: 'not completed yet' }[status];
          const content = (
            <>
              <span
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full font-mono text-mono-md ${
                  isCurrent
                    ? `${border} dta-shadow-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary`
                    : status === 'completed'
                      ? `${border} bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary`
                      : `border-2 border-dashed border-light-outline-subtle dark:border-dark-outline ${muted}`
                }`}
              >
                {status === 'skipped' ? <Icon name="remove" /> : stage}
              </span>
              <span className={`hidden sm:block text-center font-label text-label-sm ${isCurrent ? '' : muted}`}>{status === 'skipped' ? 'Left out' : (title ?? `Stage ${stage}`)}</span>
              <span className="sr-only">
                Stage {stage}, {words}
              </span>
            </>
          );
          const className = 'flex flex-col items-center gap-1.5 rounded-lg p-1';
          return (
            <li key={stage} className="flex-1 min-w-0">
              {status === 'completed' && !isCurrent ? (
                <Link href={`/survey/${attemptId}/insights/${stage}`} replace prefetch={false} className={`dta-press ${className} ${focusRing}`}>
                  {content}
                </Link>
              ) : (
                <div className={className} aria-current={isCurrent ? 'page' : undefined}>
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const Emblem = ({ icon }) => (
  <div className={`shrink-0 hidden sm:flex relative w-20 h-20 rounded-xl items-center justify-center bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone ${border} dta-shadow-md`} aria-hidden="true">
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="32" r="26" className="dta-hairline-orbit stroke-light-outline/40" strokeWidth="1.2" strokeDasharray="3 4" />
      <g className="dta-orbit-radar">
        <circle cx="32" cy="6" r="3" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.7" />
      </g>
    </svg>
    <span className="dta-float inline-flex">
      <Icon name={icon} className="text-[32px]" />
    </span>
  </div>
);

const Interests = ({ insight }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
    <div className="flex flex-col gap-4 min-w-0">
      <Card title="Areas you seem interested in" icon="favorite">
        {insight.drawnTo.length > 0 ? <Highlights items={insight.drawnTo} /> : <Quiet>No area stands out yet. After one stage that is quite normal.</Quiet>}
      </Card>
      <Card title="Good to know" icon="info">
        <Facts items={insight.observations} />
      </Card>
    </div>
    <Card title="Interests discovered so far" icon="travel_explore">
      {insight.discovered.length > 0 ? <Topics entries={insight.discovered} levels notes={!allOnce(insight.discovered)} /> : <Quiet>There is no answer to show yet, because you skipped these questions or have not tried the activities.</Quiet>}
    </Card>
  </div>
);

const Style = ({ insight }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
    <div className="flex flex-col gap-4 min-w-0">
      <Card title="Emerging strengths" icon="auto_awesome" text="Ways of thinking that you say sound like you. This is not a test of ability.">
        {insight.strengths.length > 0 ? <Highlights items={insight.strengths} /> : <Quiet>Nothing stands out yet. More thinking topics follow later in the survey.</Quiet>}
      </Card>
      <Card title="Thinking patterns" icon="psychology">
        {insight.thinking.length > 0 ? <Topics entries={insight.thinking} notes={!allOnce(insight.thinking, insight.workStyle)} /> : <Quiet>There is no answer to show yet.</Quiet>}
      </Card>
    </div>
    <div className="flex flex-col gap-4 min-w-0">
      <Card title="Work style" icon="groups" text="Each topic has two equally good sides.">
        {insight.workStyle.length > 0 ? <Topics entries={insight.workStyle} notes={!allOnce(insight.thinking, insight.workStyle)} /> : <Quiet>There is no answer to show yet.</Quiet>}
      </Card>
      <Card title="Good to know" icon="info">
        <Facts items={insight.observations} />
      </Card>
    </div>
  </div>
);

const EVIDENCE = [
  ['supports', 'Supporting evidence', 'add_circle', 'Nothing beyond the core areas above.'],
  ['missing', 'Missing evidence', 'help', 'Nothing is missing.'],
  ['contradicts', 'Contradictory evidence', 'swap_horiz', 'Nothing points another way.'],
];

function Direction({ direction, open }) {
  const look = careerLook(direction.id);
  return (
    <article className={`bg-light-surface-container dark:bg-dark-surface-container ${border} rounded-xl p-4 md:p-5 dta-shadow-md flex flex-col gap-3 min-w-0`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className={`inline-flex items-center justify-center w-9 h-9 rounded-md border-2 border-light-outline shrink-0 ${look.colorClass}`}>
          <Icon name={look.icon} className="text-[20px]" />
        </span>
        <h3 className="font-headline text-title-lg">{direction.name}</h3>
        <span className="px-2.5 py-0.5 rounded-full border-2 border-dashed border-light-outline dark:border-dark-outline font-label text-label-sm">Provisional</span>
      </div>
      <p className={`font-body text-body-sm ${muted}`}>{direction.description}</p>
      <div className="flex flex-col gap-1.5">
        <h4 className="font-title text-[14.5px]">Why it is emerging</h4>
        <p className="font-body text-body-sm">{direction.strength}.</p>
        <Facts items={direction.reasons} />
      </div>
      <details open={open} className={`group rounded-lg ${border} bg-light-surface-container-low dark:bg-dark-surface-container-low`}>
        <summary className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 ${focusRing}`}>
          <span className="font-body text-body-sm">
            <strong className="font-title">Evidence:</strong> {direction.supports.length} supporting, {direction.missing.length} missing, {direction.contradicts.length} contradictory
          </span>
          <Icon name="expand_more" className="text-[20px] transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180" />
        </summary>
        <div className="px-3 pb-3 grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-3">
          {EVIDENCE.map(([key, title, icon, empty]) => (
            <div key={key} className="min-w-0 flex flex-col gap-1.5 pt-2 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
              <h5 className="font-title text-[13.5px] flex items-center gap-1.5">
                <Icon name={icon} className="text-[16px]" />
                {title}
              </h5>
              {direction[key].length === 0 ? (
                <Quiet>{empty}</Quiet>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {direction[key].map(({ kind, name, text }) => (
                    <li key={`${kind} ${name}`} className="font-body text-[13px] leading-snug break-words">
                      <strong className="font-title">{name}</strong> <span className={muted}>({kind.toLowerCase()}): {text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </details>
      {direction.howFirm.map((text) => (
        <p key={text} className={`font-body text-[13px] leading-snug ${muted}`}>
          {text}
        </p>
      ))}
    </article>
  );
}

const join = (names) => names.join(', ');

function Changes({ changes: { since, added, removed, kept } }) {
  const title = `What changed since stage ${since}`;
  if (added.length + removed.length === 0) {
    return (
      <Card title={title} icon="history">
        <Quiet>{kept.length > 0 ? `Nothing: ${join(kept)} ${kept.length === 1 ? 'is' : 'are'} still in front.` : 'Nothing: no direction was in front then either.'}</Quiet>
      </Card>
    );
  }
  return (
    <Card title={title} icon="history">
      <Facts
        items={[
          added.length > 0 && `New: ${join(added)}.`,
          ...removed.map(({ name, now }) => `No longer in front: ${name}. Now under "${now}".`),
          kept.length > 0 && `Still in front: ${join(kept)}.`,
        ].filter(Boolean)}
      />
    </Card>
  );
}

function Directions({ insight }) {
  const { directions, sharedAnswers, earlySigns, headline, missing, oneAnswer, contradictory, changes } = insight;
  return (
    <div className="flex flex-col gap-4">
      <p role="note" className={`px-3 py-2.5 rounded-lg ${border} bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary font-body text-body-sm flex items-start gap-2`}>
        <Icon name="edit_note" className="text-[20px]" />
        <span>
          <strong className="font-title">Provisional and subject to change.</strong> This shows your answers so far. Every stage can add, change or remove a direction.
        </span>
      </p>
      {changes && <Changes changes={changes} />}
      {headline && (
        <Card title={headline.title} icon={directions.length > 0 ? 'balance' : 'info'} text={headline.text}>
          {headline.findings.length > 0 && <Facts items={headline.findings} />}
        </Card>
      )}
      {directions.length > 0 && (
        <section className="flex flex-col gap-4" aria-labelledby="directions-title">
          <h2 id="directions-title" className="font-headline text-headline-md">
            {directions.length === 1 ? 'One provisional direction' : `${directions.length} provisional directions`}
          </h2>
          {sharedAnswers.map((text) => (
            <Quiet key={text}>{text}</Quiet>
          ))}
          {directions.map((direction) => (
            <Direction key={direction.id} direction={direction} open={directions.length <= OPEN_EVIDENCE} />
          ))}
        </section>
      )}
      {earlySigns && (
        <Card title="Early signs, not directions yet" icon="eco" text={earlySigns.meaning}>
          <ul className="flex flex-wrap gap-2">
            {earlySigns.careers.map(({ id, name }) => (
              <li key={id} className="px-2.5 py-1 rounded-full border-2 border-dashed border-light-outline dark:border-dark-outline font-label text-label-sm">
                {name}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Still missing overall" icon="help">
          {missing.length + oneAnswer.length === 0 ? (
            <Quiet>Every area of interest has at least two answers.</Quiet>
          ) : (
            <Facts
              items={[
                ...missing.map(({ name, text }) => `${name}: ${text}.`),
                oneAnswer.length > 0 && `Only one answer so far: ${oneAnswer.map((name) => `"${name}"`).join(', ')}.`,
              ].filter(Boolean)}
            />
          )}
        </Card>
        <Card title="Answers that disagree" icon="swap_horiz">
          {contradictory.length === 0 ? <Quiet>No area has answers that point both ways.</Quiet> : <Facts items={contradictory.map(({ name, text }) => `${name}: ${text}.`)} />}
        </Card>
      </div>
    </div>
  );
}

/** What comes next, in the engine's words. Nothing when the survey ended before that. */
function Next({ next, stages, inProgress }) {
  if (!next) return null;
  const isDone = stages.some(({ stage, status }) => stage === next.stage && status === 'completed');
  if (!inProgress && !isDone) return null;
  const title = next.stage === null ? 'What comes next' : isDone ? `What stage ${next.stage} went on to explore` : `What stage ${next.stage} may explore`;
  return (
    <section className={`rounded-xl ${border} p-4 md:p-5 bg-light-primary-container dark:bg-dark-surface-container-high text-light-on-primary-container dark:text-dark-on-surface flex flex-col gap-1`}>
      <h2 className="font-headline text-title-lg flex items-start gap-2">
        <Icon name="flag" className="text-[20px] mt-1" />
        {title}
      </h2>
      <p className="font-body text-body-sm">
        <strong className="font-title">{next.title}.</strong> {next.intro}
      </p>
      {next.leftOut.map((stage) => (
        <p key={stage} className="font-body text-body-sm">
          Stage {stage} is left out this time, because the survey had no question to ask there.
        </p>
      ))}
    </section>
  );
}

/**
 * The insight of one completed stage. `answered` counts all answers of the survey, so it is higher than the insight's own
 * number when the student looks back. Links replace this page in the browser's history: Back leaves the survey as before.
 */
export function StageInsightPage({ attemptId, inProgress, answered, stages, insight }) {
  const isNew = inProgress && answered === insight.answered;
  const [heading, text, icon] = HEADINGS[insight.kind === 'directions' && insight.directions.length === 0 ? 'none' : insight.kind];
  const onward = !inProgress
    ? 'Back to your results'
    : !isNew
      ? `Back to question ${answered + 1}`
      : insight.next.stage === null
        ? 'Last questions'
        : `Continue to stage ${insight.next.stage}`;
  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col text-light-on-surface dark:text-dark-on-surface">
      <header className="w-full shrink-0 border-b-2 border-light-outline dark:border-dark-outline">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-5 flex flex-col gap-5">
        <Stages attemptId={attemptId} stages={stages} current={insight.stage} />
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="min-w-0 flex flex-col gap-1.5">
            <p className="font-mono text-mono-sm flex items-center gap-1.5">
              <Icon name="check_circle" className={`text-[18px] ${isNew ? 'dta-check-pop' : ''}`} />
              Stage {insight.stage} completed · after {insight.answered} questions
            </p>
            <h1 className="font-display text-display-md-mobile md:text-[34px] md:leading-[1.12] text-balance break-words">{heading}</h1>
            <p className={`font-body text-body-md ${muted}`}>{text}</p>
          </div>
          <Emblem icon={icon} />
        </div>
        {insight.kind === 'interests' && <Interests insight={insight} />}
        {insight.kind === 'style' && <Style insight={insight} />}
        {insight.kind === 'directions' && <Directions insight={insight} />}
        <Next next={insight.next} stages={stages} inProgress={inProgress} />
      </main>

      <footer className="sticky bottom-0 z-10 w-full border-t-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-sm">
          <Link href="/dashboard" prefetch={false} className={`dta-press shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-gutter-md py-2.5 rounded-full ${border} dta-shadow-sm bg-light-surface-container dark:bg-dark-surface-container font-label text-label-lg ${focusRing}`}>
            <Icon name="home" />
            <span className="max-sm:sr-only">Dashboard</span>
          </Link>
          <p className={`hidden md:block font-mono text-mono-sm ${muted}`}>{inProgress ? 'Your answers are saved' : 'This survey is finished'}</p>
          <Link href={inProgress ? `/survey/${attemptId}` : `/results/${attemptId}`} replace prefetch={false} className={`group dta-press inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded-full ${border} dta-shadow-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg text-center ${focusRing}`}>
            {onward}
            <span className="contents max-[374px]:hidden">
              <Icon name="arrow_forward" className="text-[20px]" />
            </span>
          </Link>
        </div>
      </footer>
    </div>
  );
}

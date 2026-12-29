/** DevTrack V2 web app — the exploration summary (mega mission 26). Groups, words and counts come from the server unchanged. */
import { useEffect } from 'react';
import type { AreaView, CareerGroupView, CareerView, ResultView } from '../server/contracts.ts';
import { RESULT_LEVEL_TEXT } from './copy.ts';
import { Button, ScreenHeading } from './ui.tsx';

function Career({ career, open }: { readonly career: CareerView; readonly open: boolean }) {
  return (
    <details className="dt-career" open={open}>
      <summary>
        <h3>{career.name}</h3>
        <span>{career.description}</span>
      </summary>
      <div className="dt-career-body">
        <h4>Why it is here</h4>
        <ul className="dt-list">
          {career.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        {career.howFirm.length > 0 ? (
          <>
            <h4>How firm this is</h4>
            {career.howFirm.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </>
        ) : null}
        <h4>How it differs</h4>
        <p>{career.distinction}</p>
        {career.notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
        {career.sharesAnswersWith.length > 0 ? <p className="dt-small">Uses the same answers as {career.sharesAnswersWith.join(', ')}, so this version cannot tell them apart.</p> : null}
        {career.tryThis !== null ? (
          <div className="dt-try">
            <h4>Something small to try</h4>
            <p>{career.tryThis}</p>
          </div>
        ) : null}
      </div>
    </details>
  );
}

function Group({ group, open }: { readonly group: CareerGroupView; readonly open: boolean }) {
  return (
    <section className={`dt-group dt-group-${group.id}`} aria-labelledby={`g-${group.id}`}>
      <h2 id={`g-${group.id}`}>{group.title}</h2>
      <p>{group.meaning}</p>
      <p className="dt-small">{group.nextStep}</p>
      <div className="dt-careers">
        {group.careers.map((c) => (
          <Career key={c.id} career={c} open={open} />
        ))}
      </div>
    </section>
  );
}

function Areas({ list, words = false }: { readonly list: readonly AreaView[]; readonly words?: boolean }) {
  return (
    <ul className="dt-areas">
      {list.map((a) => (
        <li key={a.name}>
          {words ? null : <span className={`dt-mark dt-mark-${a.level}`} title={RESULT_LEVEL_TEXT[a.level]} aria-hidden="true" />}
          <span>
            <strong>{a.name}</strong>
            <span className="dt-area-status">
              {a.statusText}
              {a.note === null ? '' : `. ${a.note}`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ResultScreen({ result, busy, onDelete }: { readonly result: ResultView; readonly busy: boolean; readonly onDelete: () => void }) {
  const isLead = (g: CareerGroupView): boolean => g.id === 'leading_stronger' || g.id === 'leading_promising';
  const lead = result.groups.filter(isLead);
  const rest = result.groups.filter((g) => !isLead(g));
  // Paper cannot be expanded: open every direction while printing, then restore what was closed.
  useEffect(() => {
    let closed: HTMLDetailsElement[] = [];
    const before = (): void => {
      closed = [...document.querySelectorAll('details:not([open])')] as HTMLDetailsElement[];
      for (const d of closed) d.open = true;
    };
    const after = (): void => {
      for (const d of closed) d.open = false;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  const single = lead.reduce((n, g) => n + g.careers.length, 0) <= 3;
  return (
    <div className="dt-page dt-result">
      <ScreenHeading>What your answers point to today</ScreenHeading>
      <p className="dt-lead">
        Based on {result.interestAnswered} answer{result.interestAnswered === 1 ? '' : 's'} about kinds of work. Within each group the directions are in alphabetical order, not ranked.
      </p>
      {result.mode === 'demonstration' ? <p className="dt-draft">Demonstration: {result.draftQuestionsShown} of the {result.questionsSeen} questions were unreviewed drafts, so do not use this summary to make a decision.</p> : null}
      {result.headline === null ? null : (
        <section className="dt-card dt-headline" aria-labelledby="headline">
          <h2 id="headline">{result.headline.title}</h2>
          <p>{result.headline.text}</p>
          {result.headline.findings.length > 0 ? (
            <ul className="dt-list">
              {result.headline.findings.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : null}
        </section>
      )}
      {result.suggestsDirections && lead.length === 0 ? (
        <section className="dt-card">
          <h2>No direction stands out yet</h2>
          <p>That is a normal result. The groups below show where your answers do and do not point so far.</p>
        </section>
      ) : null}
      {lead.map((g) => (
        <Group key={g.id} group={g} open={single} />
      ))}
      {result.sharedAnswers.map((s) => (
        <p key={s} className="dt-small">
          {s}
        </p>
      ))}
      {rest.map((g) => (
        <Group key={g.id} group={g} open={false} />
      ))}
      <section aria-labelledby="areas">
        <h2 id="areas">Your answers by kind of work</h2>
        <p>Only these answers decide the groups above.</p>
        <Areas list={result.areas} />
      </section>
      <section aria-labelledby="style">
        <h2 id="style">How you like to think and work</h2>
        <p>These are notes for you. They never change a group.</p>
        <Areas list={[...result.thinking, ...result.workStyle]} words />
      </section>
      {result.learning.length + result.experience.length > 0 ? (
        <section aria-labelledby="learning">
          <h2 id="learning">Learning and experience</h2>
          <p>For your information only. Not used for any result.</p>
          <dl className="dt-points">
            {[...result.learning, ...result.experience].map((l) => (
              <div key={l.text}>
                <dt>{l.text}</dt>
                <dd>{l.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      <section aria-labelledby="next">
        <h2 id="next">What to do next</h2>
        <ul className="dt-list">
          {result.nextSteps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        {result.exploreNext.length > 0 ? (
          <details className="dt-why">
            <summary>Areas worth a second look</summary>
            <ul className="dt-list">
              {result.exploreNext.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
      <section className="dt-card" aria-labelledby="limits">
        <h2 id="limits">Please keep in mind</h2>
        <p>{result.limitations}</p>
      </section>
      <div className="dt-actions dt-no-print">
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
        <Button kind="danger" busy={busy} onClick={onDelete}>
          Delete my answers
        </Button>
      </div>
    </div>
  );
}

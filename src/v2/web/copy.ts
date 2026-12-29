/**
 * DevTrack V2 web app — fixed wording (mega mission 26). DEVELOPMENT DRAFT: none of it is approved for students.
 * Consent wording is NOT here: it comes from the server, and only once an ethics body has approved it.
 */
export const STAGE_COUNT = 5;

/** Must stay true: tests tie the time below to the service's limit. */
export const IDLE_HOURS = 2;

export interface BeforeStep {
  readonly title: string;
  readonly lead: string;
  readonly points: readonly { readonly heading: string; readonly text: string }[];
}

export const BEFORE_STEPS: readonly BeforeStep[] = Object.freeze([
  {
    title: 'How it works',
    lead: 'You will see short questions about activities, one at a time. Say how much you would enjoy each one.',
    points: [
      { heading: 'No right or wrong answers', text: 'This is not a test. Nothing here checks what you know, and you do not need to have written any code.' },
      { heading: 'Up to 50 questions, in five parts', text: 'Everyone is asked about the same 15 kinds of work, and about how they like to think and work. Expect close to 50 questions.' },
      { heading: 'Only a few questions depend on your answers', text: 'You may get an extra question where your answers are unclear or point to a direction. Otherwise, which question you get on a topic is mostly picked by chance. Questions are never written or reworded for you.' },
      { heading: 'Skip anything', text: 'Choose “I haven’t tried this yet” or skip the question. Neither ever counts against you. You may be offered one different question on the same topic. Skipping does not make the session shorter.' },
      { heading: 'Stop when you like', text: 'You can stop at any point and still see a summary of the answers you gave.' },
      { heading: 'Answers are final', text: 'A few later questions build on earlier ones, so you cannot go back. Your choice is only sent when you press Next.' },
    ],
  },
  {
    title: 'What the summary can tell you',
    lead: 'Your summary groups 16 technology directions by where your answers point today.',
    points: [
      { heading: 'It can', text: 'Suggest directions worth a closer look, show which answers led there, and give you a small thing to try for each.' },
      { heading: 'It cannot', text: 'Measure your ability, predict success or choose a career for you. There are no scores or rankings.' },
      { heading: 'It is still being developed', text: 'DevTrack has not been tested with students yet, so nobody knows how accurate it is. Treat the summary as a starting point for a conversation.' },
    ],
  },
  {
    title: 'Your privacy',
    lead: 'DevTrack asks what you enjoy, not who you are.',
    points: [
      { heading: 'What is kept', text: 'Your answers, the time of the session and a random session key. Your name, e-mail address, school and marks are never asked for.' },
      { heading: 'Where and how long', text: `Answers stay with the DevTrack program running on this computer. They are removed after ${IDLE_HOURS} hours without use, or as soon as you delete them.` },
      { heading: 'Who decides', text: 'You do. “Delete my answers” is always available, and you never have to give a reason.' },
      { heading: 'On a shared computer', text: 'Keep this browser tab to yourself, and delete your answers or close the tab when you finish.' },
    ],
  },
]);

export const RESULT_LEVEL_TEXT = Object.freeze({ higher: 'Higher interest', middle: 'In the middle', lower: 'Lower interest', mixed: 'Mixed answers', none: 'No answer yet' });

export const BLOCKED_POINTS: readonly string[] = Object.freeze([
  'Career specialists and language reviewers check every question.',
  'An assessment specialist checks the method.',
  'An ethics body approves how students take part and how answers are handled.',
  'A small, supervised trial shows whether it works as intended.',
]);

/** Shown when a changed answer arrives after an earlier one for the same question was stored. */
export const ALREADY_SAVED = 'Your first answer to that question was already saved, so your later choice was not used. You can carry on from here.';

'use client';

import { useMemo, useState } from 'react';
import { call } from '@/src/lib/api-client';
import { allChoices, INSTITUTIONS } from '@/src/lib/institutions';
import { parsePhone } from '@/src/lib/phone';
import { useAuthAction } from '@/src/lib/useAuthAction';
import { Field, FormError, IconInput, inputClass, NameInput, Notice, SubmitButton } from './AuthForm';
import { CollegeInput, NOT_LISTED } from './CollegeInput';
import { ConsentNotice, NOT_ACCEPTED } from './ConsentNotice';

const hintClass = 'font-body text-[12.5px] leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted';
const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year', '6th year'];

/** Until a choice is made it looks like the other empty fields: a required select without a value is invalid. */
function Select({ icon, children, ...props }) {
  return (
    <div className="group relative flex items-center">
      <span className="material-symbols-outlined text-[18px] text-light-on-surface-muted dark:text-dark-on-surface-muted absolute left-3.5 z-10 pointer-events-none" aria-hidden="true">
        {icon}
      </span>
      <select required className={`${inputClass} pr-10 appearance-none cursor-pointer invalid:border-dashed invalid:italic invalid:font-normal invalid:text-light-on-surface-muted/60 dark:invalid:text-dark-on-surface-muted/60 [&>option]:not-italic [&>option]:text-light-on-surface dark:[&>option]:text-dark-on-surface dark:[&>option]:bg-dark-surface-container`} {...props}>
        {children}
      </select>
      <span className="material-symbols-outlined text-[18px] text-light-on-surface-muted dark:text-dark-on-surface-muted absolute right-3 z-10 pointer-events-none" aria-hidden="true">
        expand_more
      </span>
    </div>
  );
}

const MESSAGES = {
  name: 'Please enter your full name.',
  phone: 'Please enter a valid phone number. Add the country code if it is not an Indian number, for example +971 50 123 4567.',
  college: 'Please choose your college from the suggestions, or "My college is not in this list" below them. If you are not at a college, tick the box for that.',
  unlisted: 'Please enter the name of your college.',
  course: 'Please enter your course, for example B.Tech.',
  department: 'Please enter your department, for example Computer Science.',
  year: 'Please choose your year of study.',
  graduation: 'Please enter the year in which you finish, for example 2028.',
};

/** Only a registered college has an ID. The name of any other one is just a line in the student's profile. */
const collegeOf = (college, typed) => (college.id ? { collegeId: college.id } : { unlistedCollegeName: college === NOT_LISTED ? typed : college.label });

/** Returns the request, or the message for the first field that needs attention. The server checks everything again. */
function readDetails(form, college, notice) {
  const value = (id) => form.elements[id]?.value.trim() ?? '';
  const isStudying = !form.elements.notStudying.checked;
  const phoneNumber = parsePhone(value('phone'));
  const graduation = Number(value('graduation'));
  if (value('name').length < 2) return MESSAGES.name;
  if (!phoneNumber) return MESSAGES.phone;
  if (isStudying) {
    if (!college) return MESSAGES.college;
    if (college === NOT_LISTED && value('unlisted').length < 2) return MESSAGES.unlisted;
    if (value('course').length < 2) return MESSAGES.course;
    if (value('department').length < 2) return MESSAGES.department;
    if (!value('year')) return MESSAGES.year;
    if (!Number.isInteger(graduation) || graduation < 2000 || graduation > 2100) return MESSAGES.graduation;
  }
  if (notice && !form.elements.accepted.checked) return NOT_ACCEPTED;
  return {
    name: value('name'),
    phoneNumber,
    ...(isStudying ? {
      ...collegeOf(college, value('unlisted')),
      course: value('course'),
      department: value('department'),
      yearOfStudy: Number(value('year')),
      graduationYear: graduation,
      ...(value('roll') && { rollNumber: value('roll') }),
    } : { notStudying: true }),
    ...(notice && { acceptedVersion: notice.version }),
  };
}

/** The student's own details. Without `profile` it is the first save, which needs the consent `notice` to be accepted. */
export function StudentDetailsForm({ name, email, profile, colleges, notice, destination }) {
  const isNew = !profile;
  const wasStudying = isNew || profile.course !== null;
  const [isStudying, setIsStudying] = useState(wasStudying);
  // A college that has been closed since is no longer in the list, but it is still this student's college.
  const choices = useMemo(() => {
    const isGone = profile?.collegeId && !colleges.some(({ id }) => id === profile.collegeId);
    return allChoices(isGone ? [{ id: profile.collegeId, name: profile.collegeName }, ...colleges] : colleges);
  }, [profile, colleges]);
  // A name that the student typed is in neither list. One that was picked from our list may be registered by now.
  const [initialCollege] = useState(() => {
    if (!profile || !wasStudying) return null;
    if (profile.collegeId) return choices.find(({ id }) => id === profile.collegeId);
    return INSTITUTIONS.find(({ label }) => label === profile.unlistedCollegeName) ?? NOT_LISTED;
  });
  const [college, setCollege] = useState(initialCollege);
  const isNowRegistered = college === initialCollege && INSTITUTIONS.includes(college) && !choices.includes(college);
  const [saved, setSaved] = useState(false);
  const { run, pending, error, clearError } = useAuthAction(async (form) => {
    const details = readDetails(form, college, isNew ? notice : null);
    if (typeof details === 'string') return details;
    const problem = (await call('PUT', '/profile', details)).error;
    if (problem) return problem.message;
    // A new college changes more than this form, so the page is loaded again.
    if (isNew || isStudying !== wasStudying || (isStudying && college.id !== initialCollege.id)) return null;
    setSaved(true);
    return false;
  }, destination);

  const change = () => {
    clearError();
    setSaved(false);
  };
  const common = { onChange: change, 'aria-describedby': error.message ? 'form-error' : undefined };

  return (
    <form
      className="flex flex-col gap-3.5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        run(e.currentTarget);
      }}
    >
      {isNew && (
        <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
          Please fill in the fields with a dashed border. The faint text in them is only an example.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5">
        <Field id="name" label="Full name">
          <NameInput {...common} defaultValue={name} />
        </Field>
        <Field id="email" label="Email address">
          <IconInput icon="lock" id="email" type="email" value={email} readOnly aria-describedby={isNew ? 'email-hint' : undefined} className={`${inputClass} pr-3.5 bg-light-surface-container-low! dark:bg-dark-surface-container-low! cursor-not-allowed`} />
          {isNew && (
            <p id="email-hint" className={hintClass}>
              This is the email you signed up with. It cannot be changed here.
            </p>
          )}
        </Field>
        <Field id="phone" label="Phone number">
          <IconInput icon="call" id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="e.g. 98765 43210" maxLength={30} required {...common} defaultValue={profile?.phoneNumber} />
        </Field>
        <label className="sm:col-span-2 flex items-center gap-2.5 min-h-10 cursor-pointer font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
          <input
            id="notStudying"
            type="checkbox"
            className="w-5 h-5 shrink-0 accent-light-primary cursor-pointer"
            checked={!isStudying}
            onChange={(e) => {
              change();
              setIsStudying(!e.target.checked);
            }}
          />
          I am not studying at a college
        </label>
        {isStudying && (
          <>
            <Field id="college" label="College">
              <CollegeInput
                choices={choices}
                value={college}
                describedBy={common['aria-describedby']}
                onChange={(choice) => {
                  change();
                  setCollege(choice);
                }}
              />
              {college && college !== NOT_LISTED && college !== initialCollege && (
                <p className={hintClass}>
                  {college.id ? 'This college uses DevTrack. It will be asked to confirm that you study there.' : 'This college does not use DevTrack yet. Its name is only noted in your profile, and nobody has to approve it.'}
                </p>
              )}
              {isNowRegistered && <p className={hintClass}>This college uses DevTrack now. To join it, choose it again from the suggestions.</p>}
            </Field>
            {college === NOT_LISTED && (
              <Field id="unlisted" label="Name of your college">
                <IconInput icon="edit" id="unlisted" type="text" placeholder="Type its full name" maxLength={200} required {...common} defaultValue={profile?.unlistedCollegeName ?? ''} />
              </Field>
            )}
            <Field id="course" label="Course">
              <IconInput icon="school" id="course" type="text" placeholder="e.g. B.Tech" maxLength={100} required {...common} defaultValue={profile?.course} />
            </Field>
            <Field id="department" label="Department">
              <IconInput icon="category" id="department" type="text" placeholder="e.g. Computer Science" maxLength={100} required {...common} defaultValue={profile?.department} />
            </Field>
            <Field id="year" label="Year of study">
              <Select icon="calendar_today" id="year" {...common} defaultValue={profile?.yearOfStudy ?? ''}>
                <option value="" disabled>
                  Choose your year
                </option>
                {YEARS.map((label, index) => (
                  <option key={label} value={index + 1}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="graduation" label="Graduation year">
              <IconInput icon="event" id="graduation" type="text" inputMode="numeric" placeholder="e.g. 2028" maxLength={4} required {...common} defaultValue={profile?.graduationYear} />
            </Field>
            <Field id="roll" label="Roll number (optional)">
              <IconInput icon="badge" id="roll" type="text" placeholder="Leave empty if you have none" maxLength={50} {...common} defaultValue={profile?.rollNumber ?? ''} />
            </Field>
          </>
        )}
      </div>

      {isNew && <ConsentNotice notice={notice} onChange={change} describedBy={common['aria-describedby']} />}

      <FormError error={error} />
      {saved && <Notice>Your details are saved.</Notice>}
      <div className="pt-1 sm:max-w-xs">
        <SubmitButton pending={pending} label={isNew ? 'Save and continue' : 'Save changes'} pendingLabel="Saving…" />
      </div>
    </form>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Field, FormError, IconInput, inputClass, Notice, textLinkClass } from '@/src/components/AuthForm';
import { Button, Card, ChangeButton, ConsolePage, InvitationLink, InvitationList, Item, List, PermissionBoxes, SuspendButton, useChange } from '@/src/components/Console';
import { MAX_COOLDOWN_DAYS } from '@/src/lib/cooldown';
import { STAFF_PERMISSIONS } from '@/src/lib/roles';

const plural = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;

function AddCollege() {
  const { change, pending, error } = useChange();
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const { college, city } = form.elements;
    if (await change('POST', '/colleges', { name: college.value, city: city.value })) form.reset();
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <Field id="college" label="College name">
        <IconInput icon="account_balance" id="college" type="text" minLength={2} maxLength={200} required />
      </Field>
      <Field id="city" label="City">
        <IconInput icon="location_on" id="city" type="text" minLength={2} maxLength={100} required />
      </Field>
      <FormError error={error} />
      <Button type="submit" color="main" disabled={pending} className="self-start">
        {pending ? 'Saving…' : 'Add college'}
      </Button>
    </form>
  );
}

/** How many days a student waits between two surveys. */
function CooldownForm({ days }) {
  const { change, pending, error } = useChange();
  const [saved, setSaved] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaved(false);
    if (await change('PUT', '/cooldown', { days: Number(e.currentTarget.elements.days.value) })) setSaved(true);
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit} onChange={() => setSaved(false)}>
      <Field id="days" label={`Waiting time in days (0 to ${MAX_COOLDOWN_DAYS})`}>
        <IconInput icon="calendar_today" id="days" type="number" inputMode="numeric" min={0} max={MAX_COOLDOWN_DAYS} step={1} required defaultValue={days} />
      </Field>
      <FormError error={error} />
      {saved && <Notice>Saved. The new waiting time applies now.</Notice>}
      <Button type="submit" color="main" disabled={pending} className="self-start">
        {pending ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}

const CollegeSelect = ({ colleges, ...props }) => (
  <select required className={`${inputClass} !pl-3.5 cursor-pointer`} {...props}>
    <option value="" disabled>
      Choose a college
    </option>
    {colleges.map(({ id, name, city }) => (
      <option key={id} value={id}>
        {name}, {city}
      </option>
    ))}
  </select>
);

/** Name and email, and what `children` add. `grant` turns the form into the role that the invitation gives. */
function InviteForm({ id, grant, children }) {
  const { change, pending, error } = useChange();
  const [created, setCreated] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const { name, email } = form.elements;
    setCreated(null);
    const reply = await change('POST', '/invitations', { name: name.value, email: email.value, ...grant(form.elements) });
    if (!reply) return;
    setCreated({ link: reply.link, email: email.value });
    form.reset();
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <Field id={`${id}-name`} label="Full name">
        <IconInput icon="person" id={`${id}-name`} name="name" type="text" minLength={2} maxLength={100} required />
      </Field>
      <Field id={`${id}-email`} label="Email address">
        <IconInput icon="mail" id={`${id}-email`} name="email" type="email" maxLength={254} required />
      </Field>
      {children}
      <FormError error={error} />
      {created && <InvitationLink {...created} />}
      <Button type="submit" color="main" disabled={pending} className="self-start">
        {pending ? 'Creating…' : 'Create invitation'}
      </Button>
    </form>
  );
}

function InviteStaff({ colleges }) {
  const [permissions, setPermissions] = useState(['students.view']);
  return (
    <InviteForm id="staff" grant={({ college }) => ({ collegeId: college.value, permissions })}>
      <Field id="staff-college" label="College">
        <CollegeSelect id="staff-college" name="college" defaultValue="" colleges={colleges} />
      </Field>
      <PermissionBoxes value={permissions} onChange={setPermissions} />
    </InviteForm>
  );
}

const namesOf = (permissions) => STAFF_PERMISSIONS.filter(({ id }) => permissions.includes(id)).map(({ label }) => label).join(', ') || 'No permissions yet';

/** One staff member. "Edit" opens the college and permissions below, which are saved together. */
function StaffMember({ colleges, userId, name, email, status, collegeId, collegeName, permissions }) {
  const { change, pending, error } = useChange();
  const [draft, setDraft] = useState(null);
  const save = async () => (await change('PATCH', `/people/${userId}`, draft)) && setDraft(null);
  return (
    <>
      <Item title={name} badge={status === 'suspended' ? 'Suspended' : null} lines={[email, collegeName, namesOf(permissions)]}>
        {!draft && <Button onClick={() => setDraft({ collegeId, permissions })}>Edit</Button>}
        <SuspendButton path={`/people/${userId}`} status={status} name="this person" />
        <RemoveButton userId={userId} />
      </Item>
      {draft && (
        <li className="py-3 flex flex-col gap-3">
          <Field id={`college-${userId}`} label="College">
            {/* The present college stays in the list, even when it is suspended. */}
            <CollegeSelect
              id={`college-${userId}`}
              value={draft.collegeId}
              disabled={pending}
              onChange={(e) => setDraft({ ...draft, collegeId: e.target.value })}
              colleges={colleges.filter(({ id, status: state }) => state === 'active' || id === collegeId)}
            />
          </Field>
          <PermissionBoxes value={draft.permissions} onChange={(value) => setDraft({ ...draft, permissions: value })} disabled={pending} />
          <FormError error={error} />
          <div className="flex gap-2">
            <Button color="main" disabled={pending} onClick={save}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
            <Button disabled={pending} onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </li>
      )}
    </>
  );
}

const RemoveButton = ({ userId }) => (
  <ChangeButton method="DELETE" path={`/people/${userId}`} color="danger" confirm="Remove this person?">
    Remove
  </ChangeButton>
);

export const AdminPage = ({ colleges, staff, admins, invitations, cooldownDays, me }) => (
  <ConsolePage home="/admin" title="Super Admin" text="Colleges, their students, staff and Super Admins.">
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <div className="flex flex-col gap-5 min-w-0">
        <Card title="Add a college" text="Students can choose it as soon as it is saved.">
          <AddCollege />
        </Card>
        <Card title="Assign a Super Admin" text="Super Admins are equal. Each one can do everything here, see every student and result, and suspend or remove the others.">
          <InviteForm id="admin" grant={() => ({ role: 'super_admin' })} />
        </Card>
      </div>
      <div className="flex flex-col gap-5 min-w-0">
        <Card title="Invite a staff member" text="Staff accounts are created only by invitation.">
          <InviteStaff colleges={colleges.filter(({ status }) => status === 'active')} />
        </Card>
        <Card title="Time between surveys" text="How long a student waits after a completed or early finished survey. A change applies to everyone at once, also to students who are waiting now. To let one student start earlier, find the student in their college, or under “Students without a college”.">
          <CooldownForm days={cooldownDays} />
        </Card>
      </div>
    </div>
    <Card title="Colleges" text="Open a college to approve its students. Suspending a college stops its staff at once. Its students keep their accounts and results.">
      <List empty="There are no colleges yet.">
        {colleges.map(({ id, name, city, status, staff: staffCount, students, waiting }) => (
          <Item
            key={id}
            title={
              <Link href={`/admin/colleges/${id}`} className="underline decoration-2 underline-offset-4 hover:text-light-primary-text dark:hover:text-dark-primary">
                {name}
              </Link>
            }
            badge={status === 'suspended' ? 'Suspended' : null}
            lines={[city, `${staffCount} staff, ${plural(students, 'student')}, ${waiting} waiting`]}
          >
            <SuspendButton path={`/colleges/${id}`} status={status} name="this college" />
          </Item>
        ))}
      </List>
      <Link href="/admin/students" className={`${textLinkClass} self-start`}>
        Students without a college
      </Link>
    </Card>
    <Card title="Super Admins" text="One active Super Admin must always stay.">
      <List>
        {admins.map(({ userId, name, email, status }) => (
          <Item key={userId} title={name} badge={status === 'suspended' ? 'Suspended' : userId === me ? 'You' : null} lines={[email]}>
            <SuspendButton path={`/people/${userId}`} status={status} name={userId === me ? 'yourself' : 'this person'} />
            <RemoveButton userId={userId} />
          </Item>
        ))}
      </List>
    </Card>
    <Card title="Staff" text="Removing a person ends their access at once. They can be invited again later.">
      <List empty="There are no staff members yet.">
        {staff.map((person) => (
          <StaffMember key={person.userId} colleges={colleges} {...person} />
        ))}
      </List>
    </Card>
    <Card title="Open invitations">
      <InvitationList invitations={invitations} />
    </Card>
  </ConsolePage>
);

import { Card, ConsolePage } from '@/src/components/Console';
import { StudentCards } from '@/src/components/StudentList';
import { can } from '@/src/server/access';
import { getDb } from '@/src/server/db/client';
import { withRetry } from '@/src/server/db/retry';
import { listStudents } from '@/src/server/people/people';
import { requireStaff } from '@/src/server/session';

export const metadata = { title: 'Staff | Career Compass' };

export default async function Page() {
  const actor = await requireStaff();
  const students = await withRetry(() => listStudents(getDb(), actor));
  const [seesStudents, approves] = [can(actor, 'students.view'), can(actor, 'students.approve')];
  return (
    <ConsolePage home="/staff" title={actor.collegeName} text={`Welcome, ${actor.name}. DevTrack Academy decides what you can do here.`}>
      <StudentCards students={students} sees={seesStudents} approves={approves} />
      {!approves && !seesStudents && <Card title="No permissions yet" text="Please ask DevTrack Academy to give you access." />}
    </ConsolePage>
  );
}

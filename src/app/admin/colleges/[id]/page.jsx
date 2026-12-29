import { notFound } from 'next/navigation';
import { ConsolePage } from '@/src/components/Console';
import { StudentCards } from '@/src/components/StudentList';
import { isId } from '@/src/server/api';
import { getDb } from '@/src/server/db/client';
import { withRetry } from '@/src/server/db/retry';
import { listStudents, readCollege } from '@/src/server/people/people';
import { requireSuperAdmin } from '@/src/server/session';

export const metadata = { title: 'College | Career Compass' };

export default async function Page({ params }) {
  const actor = await requireSuperAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const [college, students] = await withRetry(() => Promise.all([readCollege(getDb(), id), listStudents(getDb(), actor, id)]));
  if (!college) notFound();
  return (
    <ConsolePage home="/admin" back="All colleges and people" title={college.name} text={college.status === 'suspended' ? `${college.city}. This college is suspended.` : college.city}>
      <StudentCards students={students} />
    </ConsolePage>
  );
}

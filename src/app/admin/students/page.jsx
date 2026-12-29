import { ConsolePage } from '@/src/components/Console';
import { OtherStudents } from '@/src/components/StudentList';
import { getDb } from '@/src/server/db/client';
import { withRetry } from '@/src/server/db/retry';
import { listOtherStudents } from '@/src/server/people/people';
import { requireSuperAdmin } from '@/src/server/session';

export const metadata = { title: 'Students without a college | Career Compass' };

export default async function Page() {
  const actor = await requireSuperAdmin();
  const students = await withRetry(() => listOtherStudents(getDb(), actor));
  return (
    <ConsolePage home="/admin" back="All colleges and people" title="Students without a college" text="Their college is not on the list, or it declined them.">
      <OtherStudents students={students} />
    </ConsolePage>
  );
}

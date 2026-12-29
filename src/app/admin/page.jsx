import { readCooldownDays } from '@/src/server/assessment/cooldown';
import { getDb } from '@/src/server/db/client';
import { withRetry } from '@/src/server/db/retry';
import { listInvitations } from '@/src/server/people/invitations';
import { listColleges, listStaff, listSuperAdmins } from '@/src/server/people/people';
import { requireSuperAdmin } from '@/src/server/session';
import { AdminPage } from './AdminPage';

export const metadata = { title: 'Super Admin | Career Compass' };

export default async function Page() {
  const { userId } = await requireSuperAdmin();
  const [colleges, staff, admins, invitations, cooldownDays] = await withRetry(() => Promise.all([listColleges(getDb()), listStaff(getDb()), listSuperAdmins(getDb()), listInvitations(getDb()), readCooldownDays(getDb())]));
  return <AdminPage colleges={colleges} staff={staff} admins={admins} invitations={invitations} cooldownDays={cooldownDays} me={userId} />;
}

/** The three roles and the staff permissions. Used by pages and by the server, which enforces them. */
export const ROLES = ['super_admin', 'staff', 'student'];

export const ROLE_NAMES = { super_admin: 'Super Admin', staff: 'Staff', student: 'Student' };

const HOME = { super_admin: '/admin', staff: '/staff', student: '/dashboard' };
export const homeOf = (role) => HOME[role];

/** The longest list that a page shows. The pages say so when it is reached. */
export const LIST_LIMIT = 500;

/** What a Super Admin can allow a staff member to do, always only in the staff member's own college. */
export const STAFF_PERMISSIONS = [
  { id: 'students.view', label: 'See students', text: 'Names, contact and academic details of approved students' },
  { id: 'students.approve', label: 'Approve students', text: 'Accept or decline students who chose this college' },
  { id: 'results.view', label: 'See results', text: 'Survey results of approved students, never single answers. Includes "See students"' },
];
export const PERMISSION_IDS = STAFF_PERMISSIONS.map((permission) => permission.id);

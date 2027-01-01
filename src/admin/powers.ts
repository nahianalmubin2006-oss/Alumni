import { plainKey } from '../member/belonging';

/** The owner is known by address. The other three have a page in "admins", which the Firestore rules read. */
export type AdminRole = 'SUPER_ADMIN' | 'CO_ADMIN' | 'UNIVERSITY_ADMIN' | 'DEPARTMENT_ADMIN';
export type Work = 'members' | 'claims' | 'community' | 'content' | 'admins';

export interface AdminPerson {
  userId: string;
  name: string;
  email: string;
  role: AdminRole;
  university: string;
  department: string;
  can: Partial<Record<Work, boolean>>;
  addedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const ROLE_NAMES: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super admin', CO_ADMIN: 'Co-admin', UNIVERSITY_ADMIN: 'University admin', DEPARTMENT_ADMIN: 'Department admin',
};

/** What a co-admin can be trusted with, one by one. */
export const WORKS: Array<{ id: Work; name: string; text: string }> = [
  { id: 'members', name: 'Members', text: 'See the list, ban and unban, give the verified badge' },
  { id: 'claims', name: 'Profile handovers', text: 'Check who someone is, and hand them their profile' },
  { id: 'community', name: 'Community', text: 'Approve events and jobs, settle reports' },
  { id: 'content', name: 'Campus pages', text: 'Edit every university, department and open profile' },
  { id: 'admins', name: 'University and department admins', text: 'Appoint and remove them' },
];

/** The same answers as isStaff() in firestore.rules. Here they only decide what is shown. */
export const isStaff = (admin: AdminPerson, work: Work) => admin.role === 'SUPER_ADMIN' || (admin.role === 'CO_ADMIN' && admin.can[work] === true);
export const mayAppoint = (admin: AdminPerson, role: AdminRole) =>
  role !== 'SUPER_ADMIN' && (admin.role === 'SUPER_ADMIN' || (role !== 'CO_ADMIN' && isStaff(admin, 'admins')));

export const seatId = (university: string, department: string) => `${plainKey(university)}-${plainKey(department)}`;
export const departmentDocId = (university: string, department: string) => `dept-${seatId(university, department)}`;
export const batchDocId = (university: string, department: string, year: string) => `batch-${seatId(university, department)}-${year}`;
export const universityDocId = (name: string) => `uni-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

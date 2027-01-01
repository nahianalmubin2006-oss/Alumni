/**
 * Whether a graduate opened an account. Profiles gathered from public sources have a made-up id
 * ("usr-…"): nobody reads requests sent to them, so they are never offered as mentors.
 */
export const hasJoined = (person: { userId?: string }) => Boolean(person.userId) && !person.userId!.startsWith('usr-');
export const isMentor = (person: { userId?: string; mentorshipOpen?: boolean }) => hasJoined(person) && person.mentorshipOpen !== false;

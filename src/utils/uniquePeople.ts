interface PersonRecord {
  id: string;
  userId?: string;
  email?: string;
  updatedAt?: string;
}

/** One row per person: records that share an account or an email are the same person, and the newest wins. */
export function uniquePeople<T extends PersonRecord>(records: T[]): T[] {
  const kept: T[] = [];
  const position = new Map<string, number>();
  records.forEach((record) => {
    const email = (record.email || '').trim().toLowerCase();
    const keys = [`id:${record.userId || record.id}`, ...(email ? [`email:${email}`] : [])];
    const at = keys.map((k) => position.get(k)).find((i) => i !== undefined);
    const index = at ?? kept.length;
    if (at === undefined || (record.updatedAt || '') >= (kept[at].updatedAt || '')) kept[index] = record;
    keys.forEach((k) => position.set(k, index));
  });
  return kept;
}

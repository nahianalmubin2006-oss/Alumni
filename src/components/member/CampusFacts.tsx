import React, { useMemo, useState } from 'react';
import { unitOf } from '../../data/faculties';
import { ArrowRight, Check, Clock, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { getUniversityInfo } from '../../data/universityInfo';
import { members, plainKey } from '../../member/belonging';
import { checkFact, describeChange, missingFacts } from '../../member/facts';

interface CampusFactsProps {
  scope?: 'batch' | 'department' | 'all';
  /** Shows what this member has sent in before. */
  history?: boolean;
  className?: string;
}

/** Asks for what nobody has written down yet about the member's own campus. An administrator checks every answer. */
export const CampusFacts: React.FC<CampusFactsProps> = ({ scope = 'all', history, className = '' }) => {
  const { currentUser, userProfile } = useAuth();
  const { batches, departments, changeRequests, submitChangeRequest } = useData();
  const [passed, setPassed] = useState(0);
  const [answer, setAnswer] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState('');

  const facts = useMemo(
    () => (userProfile ? missingFacts(userProfile, { batches, departments, requests: changeRequests }, scope) : []),
    [userProfile, batches, departments, changeRequests, scope]
  );
  const mine = useMemo(
    () => changeRequests.filter((r) => r.requesterId === userProfile?.uid).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [changeRequests, userProfile?.uid]
  );
  if (!currentUser || !userProfile || (facts.length === 0 && !(history && mine.length))) return null;
  const fact = facts[passed % Math.max(1, facts.length)];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fact) return;
    const { value, problem: wrong } = checkFact(fact.field, answer);
    if (value === undefined) {
      setProblem(wrong || 'Please check this.');
      return;
    }
    setSaving(true);
    setProblem('');
    try {
      await submitChangeRequest({
        requesterId: currentUser.uid,
        requesterName: userProfile.name,
        requesterEmail: currentUser.email || '',
        requesterRole: userProfile.role,
        targetType: fact.target,
        targetId: fact.targetId,
        targetTitle: fact.targetTitle.slice(0, 240),
        university: userProfile.university || '',
        department: userProfile.department || '',
        oldValue: 'Not recorded',
        newValue: JSON.stringify({ [fact.field]: value, ...(fact.target === 'BATCH' ? { year: userProfile.graduationYear } : {}) }),
        reason: 'Sent in by a member of this campus',
      });
      setAnswer('');
      setSent('Thank you. Once it has been checked it goes live, with your name beside it.');
      window.setTimeout(() => setSent(''), 7000);
    } catch {
      setProblem('That could not be sent. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const live = mine.filter((r) => r.status === 'APPROVED').length;

  return (
    <section className={`facts ${className}`} aria-label="Help write down your campus">
      {fact && (
        <form key={`${fact.targetId}-${fact.field}`} onSubmit={submit} className="facts-question">
          <p className="text-base font-semibold text-blue-700">Only someone who was there would know</p>
          <h2 className="display text-2xl sm:text-3xl font-bold leading-tight mt-1 text-balance">{fact.ask}</h2>
          <p className="mt-2 text-base text-slate-600">{fact.why}</p>
          {fact.long
            ? <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} maxLength={400} aria-label={fact.ask} placeholder={fact.placeholder} className="account-input mt-4 text-base" />
            : <input value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={200} inputMode={fact.number ? 'numeric' : 'text'} aria-label={fact.ask} placeholder={fact.placeholder} className="account-input mt-4 text-base" />}
          {problem && <p role="alert" className="mt-2 text-base font-semibold text-rose-700">{problem}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="submit" disabled={saving} className="btn btn-primary">{saving ? 'Sending…' : 'Write it down'} {!saving && <ArrowRight className="w-4 h-4" />}</button>
            {facts.length > 1 && <button type="button" onClick={() => { setPassed((n) => n + 1); setAnswer(''); setProblem(''); }} className="link-more">I do not know</button>}
          </div>
        </form>
      )}
      <p role="status" className={sent ? 'mt-4 flex items-start gap-2 text-base font-semibold text-emerald-700' : 'sr-only'}>{sent && <><Check className="w-5 h-5 mt-0.5 shrink-0" /> {sent}</>}</p>

      {history && mine.length > 0 && (
        <div className={fact ? 'mt-6 pt-5 border-t border-slate-200' : ''}>
          <h3 className="text-lg font-bold navy">{live > 0 ? `${live} ${live === 1 ? 'thing' : 'things'} on this site came from you` : 'What you have sent in'}</h3>
          <ul className="mt-3 space-y-2.5">
            {mine.slice(0, 5).map((request) => (
              <li key={request.id} className="flex items-start gap-2.5 text-base">
                {request.status === 'APPROVED' ? <Check className="w-5 h-5 mt-0.5 text-emerald-600 shrink-0" aria-hidden="true" /> : <Clock className="w-5 h-5 mt-0.5 text-slate-400 shrink-0" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block font-semibold text-slate-800 break-words">{describeChange(request.newValue)}</span>
                  <span className="block text-sm text-slate-500">{request.targetTitle}. {request.status === 'APPROVED' ? 'Live' : request.status === 'REJECTED' ? 'Could not be confirmed' : 'Being checked'}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

interface KnowThisPlaceProps {
  university: string;
  department?: string;
  year?: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  className?: string;
}

/** On the page of a campus: a question for those who belong to it, and an open door for those who have not joined. */
export const KnowThisPlace: React.FC<KnowThisPlaceProps> = ({ university, department, year, onNavigate, className }) => {
  const { currentUser, userProfile, loading } = useAuth();
  const { alumni } = useData();
  if (loading) return null;
  if (currentUser) {
    const belongs = plainKey(userProfile?.university) === plainKey(university)
      && (!department || plainKey(userProfile?.department) === plainKey(department))
      && (!year || userProfile?.graduationYear === year);
    return belongs ? <CampusFacts scope={year ? 'batch' : department ? 'department' : 'all'} className={className} /> : null;
  }
  const short = getUniversityInfo(university)?.short || university;
  const here = members(alumni).filter((a) => plainKey(a.university) === plainKey(university) && (!department || plainKey(a.department) === plainKey(department)) && (!year || a.graduationYear === year)).length;
  return (
    <section className={`seats sm:flex sm:items-center sm:justify-between sm:gap-8 ${className || ''}`}>
      <div>
        <h2 className="display text-2xl sm:text-3xl font-bold leading-tight text-balance">{here === 0 ? `Be the first from ${year ? `the class of ${year}` : department ? `this ${unitOf(university)}` : short}` : `${here} from ${short} ${here === 1 ? 'is' : 'are'} here. Are you one of them?`}</h2>
        <p className="mt-2 text-base opacity-85">{here === 0 ? 'Whoever comes next will find your name at the top.' : 'Add yourself, and old friends can find you.'}</p>
      </div>
      <button
        type="button"
        onClick={() => onNavigate('account', { mode: 'signup', uni: university, ...(department ? { dept: department } : {}), ...(year ? { year, type: 'Alumni' } : {}) })}
        className="btn seats-invite mt-5 sm:mt-0 shrink-0"
      >
        <UserPlus className="w-4 h-4" /> I studied here
      </button>
    </section>
  );
};

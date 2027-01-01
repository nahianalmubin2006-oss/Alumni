import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, SendHorizontal } from 'lucide-react';
import { friendsOf, listen, markSeen, sendMessage, type Friend, type Message } from '../community/messages';
import { Face } from '../components/Face';
import { timeAgo } from '../components/NewsCard';
import { PageHead } from '../components/PageHead';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';

interface MessagesViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  pageParams: Record<string, string>;
}

const dayOf = (date: Date) => date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

const Thread: React.FC<{ friend: Friend; uid: string; myName: string; onNavigate: MessagesViewProps['onNavigate'] }> = ({ friend, uid, myName, onNavigate }) => {
  const { cancelConnectionRequest } = useData();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [size, setSize] = useState(40);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const [leaving, setLeaving] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const { request } = friend;

  useEffect(() => listen(request.id, size, setMessages, () => setProblem('The messages could not be loaded.')), [request.id, size]);
  // Reading is what makes a message read, so this waits until the page is really looked at.
  useEffect(() => {
    if (!friend.unread) return;
    const see = () => document.visibilityState === 'visible' && void markSeen(request, uid).catch(() => undefined);
    see();
    document.addEventListener('visibilitychange', see);
    return () => document.removeEventListener('visibilitychange', see);
  }, [friend.unread, request.lastAt]);
  useLayoutEffect(() => {
    if (atEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  const send = (event?: React.FormEvent) => {
    event?.preventDefault();
    const words = text.trim();
    if (!words) return;
    setText('');
    setProblem('');
    atEnd.current = true;
    sendMessage(friend, uid, myName, words).catch(() => {
      setText((now) => now || words);
      setProblem('That was not sent. Check your connection and try again.');
    });
  };

  return (
    <section className="thread" aria-label={`Messages with ${friend.name}`}>
      <header className="thread-top">
        <button type="button" onClick={() => onNavigate('messages')} aria-label="All messages" className="thread-back"><ArrowLeft className="w-5 h-5" /></button>
        <button type="button" onClick={() => onNavigate('alumniProfile', { id: friend.alumniId || friend.id, name: friend.name })} className="by is-open flex-1"><Face name={friend.name} photo={friend.photo} className="w-11 h-11 text-base" /><span className="min-w-0"><span className="block text-lg font-bold navy leading-tight truncate">{friend.name}</span><span className="block text-sm text-slate-500 truncate">{friend.about}</span></span></button>
        {leaving
          ? <button type="button" onClick={() => void cancelConnectionRequest(request.id).then(() => onNavigate('messages'))} className="btn btn-compact bg-rose-700 text-white">Yes, disconnect</button>
          : <button type="button" onClick={() => setLeaving(true)} className="link-more">Disconnect</button>}
      </header>
      <div ref={list} className="thread-list" onScroll={(e) => { const box = e.currentTarget; atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < 60; }}>
        {messages && messages.length >= size && <button type="button" onClick={() => { atEnd.current = false; setSize(size + 60); }} className="link-more mx-auto my-2">Earlier messages</button>}
        {messages?.length === 0 && <p className="thread-empty"><b className="display">Say hello to {friend.name.split(' ')[0]}</b>Ask what they are doing these days. Only the two of you see this on the site.</p>}
        {messages?.map((message, index) => {
          const mine = message.senderId === uid;
          const before = messages[index - 1];
          return (
            <React.Fragment key={message.id}>
              {(!before || dayOf(before.at) !== dayOf(message.at)) && <p className="thread-day">{dayOf(message.at)}</p>}
              <p className={`bubble ${mine ? 'is-mine' : ''}`}>{message.text}<time dateTime={message.at.toISOString()}>{message.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></p>
            </React.Fragment>
          );
        })}
      </div>
      {problem && <p role="alert" className="px-4 pb-2 text-base font-semibold text-rose-700">{problem}</p>}
      <form onSubmit={send} className="thread-write">
        <textarea
          value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000} aria-label={`Write to ${friend.name}`} placeholder="Write something" className="account-input text-base"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }}
        />
        <button type="submit" disabled={!text.trim()} aria-label="Send" className="btn btn-primary"><SendHorizontal className="w-5 h-5" /></button>
      </form>
    </section>
  );
};

/** Conversations between people who accepted each other. */
export const MessagesView: React.FC<MessagesViewProps> = ({ onNavigate, pageParams }) => {
  const { currentUser, userProfile, loading } = useAuth();
  const { connectionRequests } = useData();
  const uid = currentUser?.uid || '';
  const friends = friendsOf(connectionRequests, uid);
  const open = friends.find((friend) => friend.request.id === pageParams.with);

  if (loading) return <div className="max-w-5xl mx-auto px-4 py-10"><div className="h-64 rounded-3xl bg-slate-100 animate-pulse" /></div>;
  if (friends.length === 0) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <PageHead title="Messages" text={currentUser ? 'You can write to people once they have accepted your request.' : 'Log in to read and write messages.'}>
          <button type="button" onClick={() => (currentUser ? onNavigate('alumni') : onNavigate('account', { mode: 'login' }))} className="btn btn-join">{currentUser ? 'Find someone you know' : 'Log in'}</button>
        </PageHead>
      </div>
    );
  }
  return (
    <div className={`messages max-w-6xl mx-auto ${open ? 'has-open' : ''}`}>
      <aside className="messages-list">
        <h1 className="display text-3xl font-bold navy px-4 pt-5 pb-3">Messages</h1>
        <ul>
          {friends.map((friend) => (
            <li key={friend.request.id}>
              <button type="button" onClick={() => onNavigate('messages', { with: friend.request.id })} aria-current={open?.request.id === friend.request.id ? 'true' : undefined} className="friend-row">
                <Face name={friend.name} photo={friend.photo} className="w-12 h-12 text-base" />
                <span className="min-w-0 flex-1"><span className="block text-base font-bold navy truncate">{friend.name}</span><span className={`block text-sm truncate ${friend.unread ? 'font-bold text-blue-700' : 'text-slate-500'}`}>{friend.unread ? 'New message' : friend.about}</span></span>
                <span className="text-sm text-slate-500 shrink-0">{friend.unread ? <i className="unread-dot" /> : timeAgo(friend.lastAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      {open && userProfile ? <Thread key={open.request.id} friend={open} uid={uid} myName={userProfile.name} onNavigate={onNavigate} /> : <div className="messages-none"><p>Choose someone to read what they wrote.</p></div>}
    </div>
  );
};

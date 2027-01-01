import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { chromeLink, inAppBrowser, type LoginTrouble } from '../utils/loginHelp';

export const GoogleButton: React.FC<{ onClick: () => void; busy: boolean }> = ({ onClick, busy }) => (
  <button type="button" onClick={onClick} disabled={busy} className="btn btn-secondary w-full">
    {busy ? <RefreshCw className="w-5 h-5 animate-spin" /> : (
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
      </svg>
    )}
    <span>{busy ? 'Waiting for Google…' : 'Continue with Google'}</span>
  </button>
);

/** Leads out of an app's built-in browser, where Google refuses to work. */
export const OpenInBrowser: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const link = chromeLink(navigator.userAgent, window.location.href);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      window.prompt('Copy this address and open it in your browser', window.location.href);
    }
  };
  return (
    <div className="flex flex-wrap gap-2.5">
      {link && <a href={link} className="btn btn-primary"><ExternalLink className="w-4 h-4" /> Open in Chrome</a>}
      <button type="button" onClick={copy} className="btn btn-secondary">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? 'Copied. Paste it in your browser' : 'Copy the link'}</button>
    </div>
  );
};

/** Said before anyone tries, when the page is open inside another app. */
export const InAppNotice: React.FC = () => {
  const app = inAppBrowser(navigator.userAgent);
  if (!app) return null;
  return (
    <div className="login-trouble">
      <p className="text-lg font-bold">You are inside {app}</p>
      <p className="mt-1 mb-3 text-base">Google does not allow signing in from here. In Chrome or Safari it works. Email and password work here too.</p>
      <OpenInBrowser />
    </div>
  );
};

interface TroubleProps {
  trouble: LoginTrouble | null;
  onGoogle: () => void;
  onReset: () => void;
  onJoin: () => void;
}

/** Stands right beside the button that was pressed, so nobody has to look for what went wrong. */
export const LoginTroubleNote: React.FC<TroubleProps> = ({ trouble, onGoogle, onReset, onJoin }) => {
  const note = useRef<HTMLDivElement>(null);
  useEffect(() => {
    note.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [trouble]);
  if (!trouble) return null;
  return (
    <div role="alert" ref={note} className="login-trouble">
      <p className="text-lg font-bold">{trouble.title}</p>
      <p className="mt-1 text-base">{trouble.text}</p>
      {trouble.steps.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2.5">
          {trouble.steps.includes('browser') && <OpenInBrowser />}
          {trouble.steps.includes('retry') && <button type="button" onClick={onGoogle} className="btn btn-primary">Try again</button>}
          {trouble.steps.includes('google') && <button type="button" onClick={onGoogle} className="btn btn-primary">Use Google</button>}
          {trouble.steps.includes('reset') && <button type="button" onClick={onReset} className="btn btn-secondary">Set a new password</button>}
          {trouble.steps.includes('join') && <button type="button" onClick={onJoin} className="btn btn-secondary">Join again</button>}
        </div>
      )}
    </div>
  );
};

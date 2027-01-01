/** What a person can do next. The login page turns these into buttons. */
export type LoginStep = 'google' | 'reset' | 'join' | 'browser' | 'retry';
export interface LoginTrouble {
  title: string;
  text: string;
  steps: LoginStep[];
}

const IN_APP: Array<[RegExp, string]> = [
  [/Orca|MessengerForiOS|FB_IAB\/MESSENGER/i, 'Messenger'],
  [/FBAN|FBAV|FB_IAB/i, 'Facebook'],
  [/Instagram/i, 'Instagram'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/WhatsApp/i, 'WhatsApp'],
  [/TikTok|musical_ly|BytedanceWebview/i, 'TikTok'],
  [/Snapchat/i, 'Snapchat'],
  [/\bLine\//i, 'Line'],
  [/; wv\)/i, 'this app'],
];

/** The app whose built-in browser shows this page, if any. Google refuses to sign people in there. */
export const inAppBrowser = (userAgent: string): string => IN_APP.find(([pattern]) => pattern.test(userAgent))?.[1] || '';

/** Opens the same page in Chrome on Android. Other phones have no such address, so they get the link to copy. */
export const chromeLink = (userAgent: string, href: string): string =>
  /Android/i.test(userAgent) ? `intent://${href.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;end` : '';

const codeOf = (error: unknown) => String((error as { code?: string })?.code || '');
const wordsOf = (error: unknown) => String((error as { message?: string })?.message || '');

/** Explains why signing in with Google stopped. Nothing is left unsaid, not even a window that just closed. */
export function googleTrouble(error: unknown, userAgent: string): LoginTrouble {
  const app = inAppBrowser(userAgent);
  const code = codeOf(error);
  if (app) {
    return { title: `Google does not work inside ${app}`, text: 'Open this page in Chrome or Safari, and it will. You can also use an email and a password here.', steps: ['browser'] };
  }
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return { title: 'The Google window closed early', text: 'Try again, choose your account, and wait until the window closes by itself.', steps: ['retry'] };
    case 'auth/popup-blocked':
      return { title: 'Your browser blocked the Google window', text: 'Allow pop-ups for this site when the browser asks, then try again.', steps: ['retry'] };
    case 'auth/network-request-failed':
      return { title: 'No connection to Google', text: 'Check your internet. An ad blocker or a VPN can also be in the way.', steps: ['retry'] };
    case 'auth/web-storage-unsupported':
      return { title: 'Your browser blocks sign-in data', text: 'Turn off private browsing, or allow cookies for this site.', steps: ['retry'] };
    default:
      return /suspended/i.test(wordsOf(error))
        ? { title: 'This account is suspended', text: wordsOf(error), steps: [] }
        : { title: 'Google sign-in did not finish', text: `Please try again. If it keeps happening, send us this: ${code || wordsOf(error).slice(0, 120) || 'no reason given'}.`, steps: ['retry'] };
  }
}

/** Explains a failed password. The server never says which half was wrong, so every likely reason gets a way out. */
export function passwordTrouble(error: unknown): LoginTrouble {
  const code = codeOf(error);
  if (/user-not-found|wrong-password|invalid-credential|invalid-login/i.test(code)) {
    return {
      title: 'That email and password do not match',
      text: 'If you ever used Google with this email, use Google again: it replaces the password. If you joined our earlier test site, that account did not move, so please join once more.',
      steps: ['google', 'reset', 'join'],
    };
  }
  if (/too-many-requests/i.test(code)) return { title: 'Too many tries', text: 'Wait a few minutes, or set a new password.', steps: ['reset'] };
  if (/invalid-email/i.test(code)) return { title: 'That is not an email address', text: 'Look for a missing letter or a space.', steps: [] };
  if (/network-request-failed/i.test(code)) return { title: 'No connection', text: 'Check your internet and try again.', steps: [] };
  return { title: 'You could not be logged in', text: wordsOf(error) || 'Please try again.', steps: ['reset'] };
}

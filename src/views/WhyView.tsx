import '@fontsource-variable/anek-bangla';
import React, { useState } from 'react';
import { ArrowRight, Check, ChevronDown, Share2 } from 'lucide-react';
import { KindArt } from '../components/community/KindArt';
import { useAuth } from '../context/AuthContext';
import { WHY, type Reader, type WhyLanguage } from '../data/why';

interface WhyViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  pageParams?: Record<string, string>;
}

const READERS: Reader[] = ['graduate', 'student', 'leader'];

/** The answer to "why should I join?", made to be sent to people who have not been here yet. */
export const WhyView: React.FC<WhyViewProps> = ({ onNavigate, pageParams }) => {
  const { currentUser } = useAuth();
  // Links inside the site ask for English. The posters carry the bare address, and they are in Bangla.
  const [language, setLanguage] = useState<WhyLanguage>(pageParams?.lang === 'en' ? 'en' : 'bn');
  const [reader, setReader] = useState<Reader>(READERS.find((one) => one === pageParams?.for) || 'graduate');
  const [copied, setCopied] = useState(false);
  const words = WHY[language];
  const mine = words.readers[reader];

  /** The address always opens what is on the screen, so that it can be copied from the top as well. */
  const show = (next: { language?: WhyLanguage; reader?: Reader }) => {
    const lang = next.language || language;
    const who = next.reader || reader;
    setLanguage(lang);
    setReader(who);
    window.history.replaceState(window.history.state, '', `/why?lang=${lang}&for=${who}`);
  };
  const share = async () => {
    const url = `${window.location.origin}/why?lang=${language}&for=${reader}`;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ text: words.shareText, url });
      else {
        await navigator.clipboard.writeText(`${words.shareText}\n${url}`);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch { /* closing the share window is not a mistake */ }
  };
  const join = () => onNavigate('account', currentUser ? {} : { mode: 'signup', type: reader === 'student' ? 'Student' : 'Alumni' });

  return (
    <div lang={language} className={language === 'bn' ? 'why-bangla' : ''}>
      <section className="why-hero">
        <div className="max-w-6xl mx-auto px-5 sm:px-6">
          <div className="segmented why-language" role="group" aria-label="Language">
            {([['en', 'English'], ['bn', 'বাংলা']] as const).map(([code, name]) => <button key={code} type="button" lang={code} aria-pressed={language === code} onClick={() => show({ language: code })}>{name}</button>)}
          </div>
          <h1 className="display mt-6 text-5xl sm:text-6xl lg:text-7xl font-extrabold leading-[1.05] text-balance">{words.title}</h1>
          <p className="mt-4 text-lg sm:text-xl text-white/90 max-w-2xl leading-relaxed">{words.intro}</p>
          <p className="mt-8 text-lg font-semibold" id="why-who">{words.who}</p>
          <div className="why-gates" role="group" aria-labelledby="why-who">
            {READERS.map((one) => (
              <button key={one} type="button" aria-pressed={reader === one} onClick={() => show({ reader: one })} className="why-gate">
                <i aria-hidden="true" />
                <span>{words.readers[one].label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <section aria-live="polite">
          <h2 className="section-title">{mine.heading}</h2>
          <ul key={reader} className="mt-5 sm:mt-8 grid md:grid-cols-3 gap-3 md:gap-5">
            {mine.reasons.map(({ art, title, text }) => (
              <li key={title} className={`why-reason kind-${art}`}>
                <KindArt kind={art} />
                <div><h3 className="display text-2xl font-bold leading-tight">{title}</h3><p className="mt-2 text-base leading-relaxed">{text}</p></div>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" onClick={join} className="btn btn-join">{currentUser ? words.open : words.join} <ArrowRight className="w-5 h-5" /></button>
            <button type="button" onClick={share} className="btn btn-secondary">{copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />} <span aria-live="polite">{copied ? words.copied : words.share}</span></button>
          </div>
        </section>

        <section data-arrive className="mt-14 sm:mt-20">
          <h2 className="section-title">{words.group.title}</h2>
          <p className="mt-2 text-lg text-slate-600 max-w-2xl">{words.group.text}</p>
          <div className="why-compare" role="table" aria-label={words.group.title}>
            <div role="row" className="why-head"><span role="columnheader">{words.group.need}</span><span role="columnheader">{words.group.there}</span><span role="columnheader">{words.group.here}</span></div>
            {words.group.rows.map(([need, there, here]) => <div role="row" key={need}><b role="rowheader">{need}</b><span role="cell" data-name={words.group.there}>{there}</span><span role="cell" data-name={words.group.here} className="why-here">{here}</span></div>)}
          </div>
        </section>

        <section data-arrive className="mt-14 sm:mt-20 grid md:grid-cols-[1fr_1.8fr] gap-x-12 gap-y-4">
          <h2 className="section-title">{words.doubts.title}</h2>
          <div>
            {words.doubts.list.map(([question, answer]) => (
              <details key={question} className="why-doubt"><summary>{question}<ChevronDown className="w-5 h-5 shrink-0" /></summary><p>{answer}</p></details>
            ))}
            <button type="button" onClick={() => onNavigate('terms')} className="mt-4 min-h-11 font-semibold text-blue-700 hover:underline underline-offset-4 cursor-pointer">{words.terms}</button>
          </div>
        </section>
      </div>
    </div>
  );
};

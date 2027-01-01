import React from 'react';
import { PageHead } from '../components/PageHead';

interface TermsViewProps {
  onNavigate: (page: string) => void;
  onBack?: () => void;
}

const SECTIONS: Array<[title: string, points: string[]]> = [
  ['What others can see', [
    'Your name, university, department, graduation year, work and the links you add are shown in the public directory.',
    'Your email address and student ID are not shown there.',
    'What you read, save or hide in the news stays in your own browser.',
  ]],
  ['What you add', [
    'Write only what is true, and only about yourself.',
    'Do not add another person’s contact details or photo without asking them.',
    'You can change your profile at any time.',
  ]],
  ['Events, jobs, questions and memories', [
    'Events, jobs, questions and their answers can be read by everyone, with your name, university and year.',
    'Memories and their photos are seen by members only.',
    'An administrator looks at every event and job first. That does not make us part of the event or the job, so check it yourself, and never pay to get a job.',
    'You can remove what you wrote at any time. Anyone can report something that is wrong.',
    'Messages open only for the two people who accepted each other. Other members and the administrators of this site cannot open them here. Still, do not send passwords or card numbers.',
    'Who is nearby is worked out from the city on your profile. We do not ask your phone where you are.',
  ]],
  ['What administrators can do', [
    'Administrators can close an account, give or take the badge, and remove what breaks these rules. Every such step is written down.',
    'They cannot see your password, open your messages or your requests to others, or change what you wrote about yourself.',
    'If a profile was opened for you, you can ask for it with “This is me”. An administrator checks that it is really you first. Only those who check can see the proof you send.',
  ]],
  ['The verified badge', [
    'An administrator gives the badge after checking proof of study.',
    'Changing your name, university, department or graduation year removes the badge until it is checked again.',
  ]],
  ['Be good to each other', [
    'No pretending to be someone else, no harassment, no collecting people’s details in bulk.',
    'An account that breaks this, or gives false details, can be closed. You see the reason when you log in.',
  ]],
  ['Where the information comes from', [
    'Well-known graduates are collected from Wikipedia and Wikidata. They have not joined AlumniSphere themselves.',
    'Some other profiles were collected from public sources. If one is yours and you want it changed or removed, write to us.',
    'University logos belong to their universities. Some descriptions are from Wikipedia (CC BY-SA). City positions on the globe are from GeoNames (CC BY).',
  ]],
];

export const TermsView: React.FC<TermsViewProps> = ({ onNavigate }) => (
  <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
    <PageHead title="Terms and privacy" text="The short version: be honest, be kind, and you decide what is on your profile." />
    <div className="mt-8 sm:mt-12">
      {SECTIONS.map(([title, points]) => (
        <section key={title} data-arrive className="py-7 border-t border-slate-200 grid md:grid-cols-[1fr_2fr] gap-x-10 gap-y-3">
          <h2 className="display text-xl font-bold navy">{title}</h2>
          <ul className="space-y-3 text-base text-slate-700 leading-relaxed">
            {points.map((point) => <li key={point} className="flex gap-3"><span aria-hidden="true" className="mt-2.5 w-1.5 h-1.5 rounded-full bg-marigold shrink-0" />{point}</li>)}
          </ul>
        </section>
      ))}
    </div>
    <button type="button" onClick={() => onNavigate('creator')} className="btn btn-secondary mt-4">How to reach us</button>
  </div>
);

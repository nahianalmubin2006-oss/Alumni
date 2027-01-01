import React from 'react';
import { ArrowRight } from 'lucide-react';
import { KindArt, type ArtKind } from './KindArt';

const TILES: Array<[kind: ArtKind, title: string, text: string]> = [
  ['events', 'Meet again', 'Reunions and get-togethers'],
  ['jobs', 'Find a job', 'From people of your campus'],
  ['questions', 'Ask a question', 'Someone has been there'],
  ['memories', 'Remember when', 'Old photos, old friends'],
  ['nearby', 'Who is nearby', 'Graduates in your city'],
  ['network', 'Your network', 'Connections and mentors'],
];

/** The ways into the community. */
export const CommunityTiles: React.FC<{ onNavigate: (page: string) => void; waiting?: number }> = ({ onNavigate, waiting = 0 }) => (
  <ul className="kind-tiles">
    {TILES.map(([kind, title, text]) => (
      <li key={kind} data-arrive>
        <button type="button" onClick={() => onNavigate(kind)} className={`kind-tile push kind-${kind}`}>
          <KindArt kind={kind} />
          <span className="min-w-0">
            <span className="display block text-xl sm:text-2xl font-bold leading-tight">{title}</span>
            <span className="kind-tile-text">{text}</span>
          </span>
          {kind === 'network' && waiting > 0 ? <b className="kind-count">{waiting}</b> : <ArrowRight aria-hidden="true" className="kind-go w-5 h-5" />}
        </button>
      </li>
    ))}
  </ul>
);

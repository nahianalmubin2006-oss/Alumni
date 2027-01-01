import React from 'react';
import logoColors from '../../data/logoColors.json';
import { UniversityLogo } from '../UniversityLogo';

const COLORS = logoColors as Record<string, string>;

/** A cover in the colour of someone's own university, with its crest large in the corner. */
export const CampusCover: React.FC<{ university?: string }> = ({ university }) => (
  <div className="campus-cover" style={{ ['--campus' as string]: (university && COLORS[university]) || '#1f45a8' }} aria-hidden="true">
    {university && <UniversityLogo name={university} size="xl" className="campus-cover-crest" />}
  </div>
);

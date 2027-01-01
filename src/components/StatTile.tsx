import React from 'react';
import { CountUp } from '../motion/CountUp';

/** One figure that counts up, with what it means underneath. */
export const StatTile: React.FC<{ value: number; suffix?: string; label: string }> = ({ value, suffix, label }) => (
  <div data-arrive className="stat-tile">
    <b className="display"><CountUp value={value} />{suffix}</b>
    <p>{label}</p>
  </div>
);

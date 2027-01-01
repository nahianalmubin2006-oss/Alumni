import { CampusCover } from '../member/CampusCover';
import { MemberBadge } from '../MemberBadge';
import React, { useState } from 'react';
import { Camera, Check, Palette, Pencil, Share2, Sparkle, X } from 'lucide-react';
import { getUniversityInfo } from '../../data/universityInfo';
import { UserProfile } from '../../types';

export interface CoverTheme {
  id: NonNullable<UserProfile['coverTheme']>;
  name: string;
  imageUrl?: string;
  accent: string;
}

interface ProfileHeaderProps {
  profile: UserProfile;
  /** What makes this member special here, such as being the first of a batch. */
  standing?: string;
  photo?: string;
  isUploadingPhoto: boolean;
  onUploadPhoto: (file: File) => void | Promise<void>;
  themes: CoverTheme[];
  activeTheme: CoverTheme;
  onSelectTheme: (id: CoverTheme['id']) => void;
  onEdit: () => void;
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

const secondaryButton =
  'btn btn-secondary';

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  profile,
  standing,
  photo,
  isUploadingPhoto,
  onUploadPhoto,
  themes,
  activeTheme,
  onSelectTheme,
  onEdit,
  onNavigate,
}) => {
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [showThemes, setShowThemes] = useState(false);

  const isAlumni = profile.profileType === 'Alumni';
  const publicParams = { id: profile.uid || profile.id, name: profile.name };
  const initials = (profile.name || 'U').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const headline = [profile.jobRole, profile.company].filter(Boolean).join(' at ');

  const handleShare = async () => {
    const url = `${window.location.origin}/alumni/view?${new URLSearchParams(publicParams)}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareState('copied');
    } catch {
      setShareState('failed');
    }
    setTimeout(() => setShareState('idle'), 2500);
  };

  return (
    <section className="card rounded-3xl overflow-hidden" aria-label="Your profile">
      <div className="relative h-36 sm:h-52 bg-slate-900">
        {activeTheme.imageUrl
          ? <><img src={activeTheme.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 to-transparent" /></>
          : <CampusCover university={profile.university} />}
        <button
          type="button"
          onClick={() => setShowThemes((open) => !open)}
          aria-expanded={showThemes}
          className="absolute z-10 top-3 left-3 sm:top-4 sm:left-4 inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-white bg-slate-950/60 hover:bg-slate-950/80 transition cursor-pointer"
        >
          {showThemes ? <X className="w-4 h-4" /> : <Palette className="w-4 h-4" />}
          <span>{showThemes ? 'Close' : 'Change cover'}</span>
        </button>
      </div>

      {showThemes && (
        <div className="grid grid-cols-3 sm:grid-cols-10 gap-2 px-5 pt-3 pb-16 sm:px-8 sm:pb-20">
          {themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => {
                onSelectTheme(theme.id);
                setShowThemes(false);
              }}
              title={theme.name}
              aria-label={`Use cover: ${theme.name}`}
              aria-pressed={theme.id === activeTheme.id}
              className={`relative h-14 rounded-xl overflow-hidden cursor-pointer ring-offset-2 ${
                theme.id === activeTheme.id ? 'ring-2 ring-blue-600' : 'hover:ring-2 hover:ring-slate-300'
              }`}
            >
              {theme.imageUrl ? <img src={theme.imageUrl} alt="" className="w-full h-full object-cover" /> : <CampusCover university={profile.university} />}
              <span className="absolute inset-0 mix-blend-color opacity-40" style={{ backgroundColor: theme.accent }} />
            </button>
          ))}
        </div>
      )}

      <div className="relative px-5 sm:px-8 pb-5 sm:pb-7">
        <div className="flex flex-col sm:flex-row sm:items-start gap-x-6">
          <div className="relative w-28 h-28 sm:w-36 sm:h-36 -mt-12 sm:-mt-16 shrink-0">
            <div className="profile-avatar-ring avatar w-full h-full rounded-3xl overflow-hidden flex items-center justify-center text-4xl font-black">
              {isUploadingPhoto ? (
                <span className="text-sm font-bold">Saving…</span>
              ) : photo ? (
                <img src={photo} alt={profile.name} className="w-full h-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <label
              title="Change photo"
              className="absolute -bottom-1 -right-1 w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white border-2 border-white flex items-center justify-center cursor-pointer transition focus-within:ring-2 focus-within:ring-blue-400"
            >
              <Camera className="w-4 h-4" />
              <input
                type="file"
                aria-label="Change profile photo"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={isUploadingPhoto}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void onUploadPhoto(file);
                }}
              />
            </label>
          </div>

          <div className="min-w-0 flex-1 pt-4 sm:pt-5">
            {standing && <p className="profile-place"><Sparkle className="w-4 h-4" aria-hidden="true" /> {standing}</p>}
            <h1 className="display text-3xl sm:text-5xl font-bold navy leading-tight flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="break-words min-w-0">{profile.name}</span>
              {(isAlumni || profile.profileType === 'Student') && <MemberBadge type={profile.profileType} verified={profile.isVerifiedAlumni} />}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 mt-1.5">
              {headline || [profile.department, getUniversityInfo(profile.university)?.short || profile.university].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>

        <div className="profile-actions grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2.5 mt-5">
          <button
            type="button"
            onClick={onEdit}
            className="btn btn-primary"
          >
            <Pencil className="w-4 h-4" /> Edit profile
          </button>
          <button type="button" onClick={handleShare} className={secondaryButton} aria-live="polite">
            {shareState === 'copied' ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
            {shareState === 'copied' ? 'Link copied' : shareState === 'failed' ? 'Copy failed' : 'Share'}
          </button>
        </div>
      </div>
    </section>
  );
};

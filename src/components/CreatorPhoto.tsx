import React, { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { shrinkImage } from '../utils/shrinkImage';

/** The maker of the site, standing in the gate. Only the owner can put a photo here, straight from this page. */
export const CreatorPhoto: React.FC<{ name: string }> = ({ name }) => {
  const { isSuperAdmin } = useAuth();
  const [photo, setPhoto] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'failed'>('');
  useEffect(() => {
    let left = false;
    getDoc(doc(db, 'platformSettings', 'creator')).then((found) => !left && setPhoto(String(found.data()?.photo || '')), () => undefined);
    return () => { left = true; };
  }, []);

  const choose = async (file?: File) => {
    if (!file) return;
    setState('busy');
    try {
      const small = await shrinkImage(file, 900, 'image/jpeg');
      await setDoc(doc(db, 'platformSettings', 'creator'), { photo: small, updatedAt: new Date().toISOString() });
      setPhoto(small);
      setState('');
    } catch {
      setState('failed');
    }
  };

  return (
    <div className="creator-gate">
      <div className="creator-arch">
        {photo.startsWith('data:image/jpeg')
          ? <img src={photo} alt={name} />
          : <span aria-hidden="true" className="creator-nobody"><i /><b /></span>}
      </div>
      {isSuperAdmin && (
        <label className="btn btn-join creator-pick">
          <Camera className="w-5 h-5" /> {state === 'busy' ? 'Saving…' : photo ? 'Change my photo' : 'Add my photo'}
          <input type="file" accept="image/*" disabled={state === 'busy'} className="sr-only" onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ''; }} />
        </label>
      )}
      {state === 'failed' && <p role="alert" className="mt-3 text-base font-semibold text-center">That did not work. Try another photo.</p>}
    </div>
  );
};

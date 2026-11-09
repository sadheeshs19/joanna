import { setAudioModeAsync } from 'expo-audio';

import { API_URL } from './api';

let configured = false;

/** Keep prayers playing in silent mode and with the screen locked. */
export async function configureAudio() {
  if (configured) return;
  configured = true;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix', // required for lock-screen controls
    });
  } catch {
    configured = false;
  }
}

export type Soundscape = { id: string; label: string; url: string | null };

// Soundscape files are served by the Joanna backend from /sounds.
export const SOUNDSCAPES: Soundscape[] = [
  { id: 'silence', label: 'Silence', url: null },
  { id: 'rain', label: 'Rain', url: `${API_URL}/sounds/rain.mp3` },
  { id: 'ocean', label: 'Ocean', url: `${API_URL}/sounds/ocean.mp3` },
  { id: 'bells', label: 'Church bells', url: `${API_URL}/sounds/bells.mp3` },
  { id: 'hz432', label: '432 Hz', url: `${API_URL}/sounds/432hz.mp3` },
];

export const SLEEP_TIMERS = [0, 15, 30, 60] as const; // minutes; 0 = off

export function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

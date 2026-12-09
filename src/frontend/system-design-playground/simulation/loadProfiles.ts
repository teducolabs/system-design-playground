// Load profiles: a multiplier over time applied to the rate (and user count) of every traffic source.
// Time is measured from when the profile is selected, so picking one mid-run starts it from that moment.

export type LoadProfileId = 'baseline' | 'morningRamp' | 'flashCrowd' | 'rampThenSpike';

export interface LoadProfile {
  id: LoadProfileId;
  label: string;
  description: string;
}

export const LOAD_PROFILES: LoadProfile[] = [
  { id: 'baseline', label: 'Baseline', description: 'Steady load at the configured rate' },
  { id: 'morningRamp', label: 'Morning ramp', description: 'From 20% to 150% over 2 minutes, then holds' },
  { id: 'flashCrowd', label: 'Flash crowd', description: '5× traffic from 20 s to 50 s, then back to normal' },
  { id: 'rampThenSpike', label: 'Ramp then spike', description: '50% → 150% over 60 s, a 4× spike for 15 s, then 150%' },
];

export function isLoadProfileId(value: unknown): value is LoadProfileId {
  return LOAD_PROFILES.some((profile) => profile.id === value);
}

const lerp = (from: number, to: number, ratio: number) => from + (to - from) * Math.min(1, Math.max(0, ratio));

/** Smooth step over riseSeconds to avoid an instant jump */
function step(elapsed: number, at: number, from: number, to: number, riseSeconds = 3): number {
  return lerp(from, to, (elapsed - at) / riseSeconds);
}

export function loadMultiplier(profile: LoadProfileId, elapsedSeconds: number): number {
  const t = Math.max(0, elapsedSeconds);
  switch (profile) {
    case 'baseline':
      return 1;
    case 'morningRamp':
      return lerp(0.2, 1.5, t / 120);
    case 'flashCrowd':
      if (t < 20) return 1;
      if (t < 50) return step(t, 20, 1, 5);
      return step(t, 50, 5, 1);
    case 'rampThenSpike':
      if (t < 60) return lerp(0.5, 1.5, t / 60);
      if (t < 75) return step(t, 60, 1.5, 4);
      return step(t, 75, 4, 1.5);
    default:
      return 1;
  }
}

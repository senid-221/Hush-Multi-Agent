export type MascotMood = 'idle' | 'processing' | 'happy';
export type AgentMotionState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'teaching'
  | 'success'
  | 'error';

export function resolveMascotMood(
  mood: MascotMood,
  agentState?: AgentMotionState
): MascotMood {
  if (!agentState || agentState === 'idle') return mood;
  if (
    agentState === 'thinking' ||
    agentState === 'listening' ||
    agentState === 'speaking' ||
    agentState === 'teaching'
  ) {
    return 'processing';
  }
  if (agentState === 'success') return 'happy';
  return 'idle';
}

export interface EyePose {
  /** Horizontal pupil offset in SVG user units (-2.4 to +2.4) */
  pupilX: number;
  /** Vertical pupil offset in SVG user units (-1.8 to +1.8) */
  pupilY: number;
  /** Eyelid openness factor from 0.05 (closed blink) to 1 (fully open) */
  lidOpen: number;
  /** Subtle head tilt in degrees (-4 to +4) */
  tiltDeg: number;
  /** Specular glint scale multiplier */
  glintScale: number;
}

export interface ParticleSeed {
  id: number;
  baseAngle: number;
  orbitRadius: number;
  angularSpeed: number;
  radialAmp: number;
  phase: number;
  size: number;
  color: string;
  kind: 'orb' | 'star';
}

export interface ParticleFrame {
  id: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  color: string;
  size: number;
  kind: 'orb' | 'star';
}

const PARTICLE_COLORS = [
  '#8f75ff',
  '#a78bfa',
  '#e879f9',
  '#60a5fa',
  '#c4b5fd',
  '#f472b6',
];

const PROCESSING_WAYPOINTS: ReadonlyArray<{ x: number; y: number; tilt: number }> = [
  { x: -1.9, y: -0.6, tilt: -2.2 },
  { x: 0.4, y: -1.3, tilt: 0.8 },
  { x: 2.0, y: -0.4, tilt: 2.4 },
  { x: 1.4, y: 0.9, tilt: 1.5 },
  { x: -1.3, y: 0.8, tilt: -1.6 },
  { x: 0.0, y: -0.2, tilt: 0.0 },
];

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Computes smooth eyelid openness [0.05, 1.0] for natural blinking.
 */
export function computeBlinkOpenness(elapsedMs: number, mood: MascotMood): number {
  const safeMs = Math.max(0, elapsedMs);
  const cycleMs = mood === 'processing' ? 1750 : 3800;
  const blinkDurationMs = mood === 'processing' ? 185 : 195;
  const phase = safeMs % cycleMs;

  // Primary blink at start of cycle
  if (phase < blinkDurationMs) {
    const norm = phase / blinkDurationMs;
    // Smooth cosine close-and-open curve: 1 -> 0.05 -> 1
    const closure = 0.5 - 0.5 * Math.cos(norm * Math.PI * 2);
    return clamp(1 - closure * 0.95, 0.05, 1);
  }

  // Occasional quick double-blink on every 2nd processing cycle or 3rd idle cycle
  const cycleIndex = Math.floor(safeMs / cycleMs);
  const triggerDouble = mood === 'processing' ? cycleIndex % 2 === 1 : cycleIndex % 3 === 2;
  const secondStart = blinkDurationMs + 105;
  if (triggerDouble && phase >= secondStart && phase < secondStart + blinkDurationMs * 0.85) {
    const norm = (phase - secondStart) / (blinkDurationMs * 0.85);
    const closure = 0.5 - 0.5 * Math.cos(norm * Math.PI * 2);
    return clamp(1 - closure * 0.92, 0.05, 1);
  }

  return 1;
}

/**
 * Computes target eye pose at elapsedMs for a given mood and optional pointer offset [-1..1].
 */
export function sampleEyePose(
  elapsedMs: number,
  mood: MascotMood,
  pointerOffset?: { x: number; y: number } | null
): EyePose {
  const safeMs = Math.max(0, elapsedMs);
  const lidOpen = computeBlinkOpenness(safeMs, mood);

  if (mood === 'processing') {
    const segMs = 620;
    const totalSegs = PROCESSING_WAYPOINTS.length;
    const rawIdx = (safeMs / segMs) % totalSegs;
    const idxA = Math.floor(rawIdx) % totalSegs;
    const idxB = (idxA + 1) % totalSegs;
    const localT = easeInOutCubic(rawIdx - Math.floor(rawIdx));

    const a = PROCESSING_WAYPOINTS[idxA];
    const b = PROCESSING_WAYPOINTS[idxB];

    return {
      pupilX: a.x + (b.x - a.x) * localT,
      pupilY: a.y + (b.y - a.y) * localT,
      lidOpen,
      tiltDeg: a.tilt + (b.tilt - a.tilt) * localT,
      glintScale: 1.08 + 0.14 * Math.sin(safeMs * 0.008),
    };
  }

  if (mood === 'happy') {
    return {
      pupilX: 0,
      pupilY: -0.45,
      lidOpen: clamp(lidOpen, 0.05, 1),
      tiltDeg: Math.sin(safeMs * 0.004) * 2.2,
      glintScale: 1.18,
    };
  }

  // Idle mood: subtle cursor gaze if provided, otherwise gentle ambient glance
  if (pointerOffset) {
    return {
      pupilX: clamp(pointerOffset.x * 2.0, -2.0, 2.0),
      pupilY: clamp(pointerOffset.y * 1.4, -1.4, 1.4),
      lidOpen,
      tiltDeg: clamp(pointerOffset.x * 1.8, -2.2, 2.2),
      glintScale: 1,
    };
  }

  // Gentle ambient idle glance
  const driftX = Math.sin(safeMs * 0.00085) * 0.9;
  const driftY = Math.cos(safeMs * 0.00062) * 0.45;
  return {
    pupilX: driftX,
    pupilY: driftY,
    lidOpen,
    tiltDeg: driftX * 0.9,
    glintScale: 1,
  };
}

/**
 * Generates deterministic particle seeds for glowing effects around the mascot.
 */
export function createParticleSeeds(count = 14): ParticleSeed[] {
  const seeds: ParticleSeed[] = [];
  for (let i = 0; i < count; i++) {
    const ratio = i / count;
    seeds.push({
      id: i,
      baseAngle: ratio * Math.PI * 2,
      orbitRadius: 24 + (i % 3) * 6,
      angularSpeed: (i % 2 === 0 ? 1 : -0.85) * (0.0012 + (i % 4) * 0.00032),
      radialAmp: 3.5 + (i % 3) * 1.8,
      phase: i * 1.37,
      size: 2.5 + (i % 4) * 0.95,
      color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
      kind: i % 3 === 0 ? 'star' : 'orb',
    });
  }
  return seeds;
}

/**
 * Evaluates a particle's position, scale, and opacity at elapsedMs and activation [0..1].
 */
export function sampleParticleFrame(
  seed: ParticleSeed,
  elapsedMs: number,
  energy: number
): ParticleFrame {
  const safeMs = Math.max(0, elapsedMs);
  const clampedEnergy = clamp(energy, 0, 1);
  const angle = seed.baseAngle + safeMs * seed.angularSpeed;
  const radialWave = Math.sin(safeMs * 0.0034 + seed.phase) * seed.radialAmp;
  const radius = (seed.orbitRadius + radialWave) * (0.68 + 0.32 * clampedEnergy);

  const shimmer = 0.5 + 0.5 * Math.sin(safeMs * 0.0052 + seed.phase * 1.7);
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius - shimmer * 2.8 * clampedEnergy;

  return {
    id: seed.id,
    x,
    y,
    scale: (0.52 + 0.78 * shimmer) * clampedEnergy,
    opacity: (0.35 + 0.65 * shimmer) * clampedEnergy,
    color: seed.color,
    size: seed.size,
    kind: seed.kind,
  };
}

import React, { useEffect, useId, useMemo, useRef } from 'react';
import {
  createParticleSeeds,
  resolveMascotMood,
  sampleEyePose,
  sampleParticleFrame,
  type AgentMotionState,
  type MascotMood,
} from '../utils/mascotMotion';

interface HushMascotProps {
  size?: number;
  mood?: MascotMood;
  agentState?: AgentMotionState;
  showBubble?: boolean;
  trackPointer?: boolean;
  className?: string;
}

export const HushMascot: React.FC<HushMascotProps> = ({
  size = 44,
  mood = 'idle',
  agentState,
  showBubble = false,
  trackPointer = false,
  className = '',
}) => {
  const effectiveMood = resolveMascotMood(mood, agentState);
  const uid = useId().replace(/:/g, '');
  const leftClipId = `hush-eye-l-${uid}`;
  const rightClipId = `hush-eye-r-${uid}`;
  const glowGradId = `hush-aura-${uid}`;
  const bodyGradId = `hush-body-${uid}`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const headGroupRef = useRef<SVGGElement | null>(null);
  const leftPupilRef = useRef<SVGGElement | null>(null);
  const rightPupilRef = useRef<SVGGElement | null>(null);
  const leftTopLidRef = useRef<SVGRectElement | null>(null);
  const leftBotLidRef = useRef<SVGRectElement | null>(null);
  const rightTopLidRef = useRef<SVGRectElement | null>(null);
  const rightBotLidRef = useRef<SVGRectElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const particleRefs = useRef<Array<SVGGElement | null>>([]);

  const moodRef = useRef<MascotMood>(effectiveMood);
  moodRef.current = effectiveMood;

  const pointerOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const seeds = useMemo(() => createParticleSeeds(14), []);

  useEffect(() => {
    if (!trackPointer) {
      pointerOffsetRef.current = null;
      return;
    }
    const handlePointerMove = (e: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (e.clientX - cx) / Math.max(window.innerWidth * 0.35, 180);
      const dy = (e.clientY - cy) / Math.max(window.innerHeight * 0.35, 180);
      pointerOffsetRef.current = {
        x: Math.max(-1, Math.min(1, dx)),
        y: Math.max(-1, Math.min(1, dy)),
      };
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [trackPointer]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    // Smoothed live interpolation state
    let curPupilX = 0;
    let curPupilY = 0;
    let curLidOpen = 1;
    let curTilt = 0;
    let curEnergy = moodRef.current === 'processing' ? 1 : 0;

    const applyFrame = (now: number) => {
      const dt = Math.min(64, Math.max(1, now - lastTime));
      lastTime = now;
      const elapsed = Math.max(0, now - startTime);
      const activeMood = moodRef.current;

      if (prefersReduced) {
        const staticEnergy = activeMood === 'processing' ? 0.85 : 0;
        if (auraRef.current) {
          auraRef.current.style.opacity = String(staticEnergy * 0.7);
        }
        particleRefs.current.forEach((node, idx) => {
          if (!node) return;
          const p = sampleParticleFrame(seeds[idx], 400, staticEnergy);
          node.setAttribute(
            'transform',
            `translate(${(32 + p.x).toFixed(2)} ${(32 + p.y).toFixed(2)}) scale(${p.scale.toFixed(2)})`
          );
          node.setAttribute('opacity', p.opacity.toFixed(2));
        });
        return;
      }

      const targetPose = sampleEyePose(
        elapsed,
        activeMood,
        activeMood === 'idle' ? pointerOffsetRef.current : null
      );

      const targetEnergy = activeMood === 'processing' ? 1 : 0;
      const gazeRate = 1 - Math.exp(-dt * 0.018);
      const blinkRate = 1 - Math.exp(-dt * 0.04);
      const energyRate = 1 - Math.exp(-dt * 0.014);

      curPupilX += (targetPose.pupilX - curPupilX) * gazeRate;
      curPupilY += (targetPose.pupilY - curPupilY) * gazeRate;
      curLidOpen += (targetPose.lidOpen - curLidOpen) * blinkRate;
      curTilt += (targetPose.tiltDeg - curTilt) * gazeRate;
      curEnergy += (targetEnergy - curEnergy) * energyRate;

      if (headGroupRef.current) {
        const bobY =
          activeMood === 'processing'
            ? Math.sin(elapsed * 0.0042) * 1.15
            : Math.sin(elapsed * 0.0018) * 0.45;
        headGroupRef.current.setAttribute(
          'transform',
          `translate(0 ${bobY.toFixed(2)}) rotate(${curTilt.toFixed(2)} 32 34)`
        );
      }

      const pupilTx = `translate(${curPupilX.toFixed(2)} ${curPupilY.toFixed(2)})`;
      if (leftPupilRef.current) {
        leftPupilRef.current.setAttribute('transform', pupilTx);
      }
      if (rightPupilRef.current) {
        rightPupilRef.current.setAttribute('transform', pupilTx);
      }

      // Eyelid shutters inside eye clip path (eye y range: 26.5 to 39.5, height 13)
      const eyeHeight = 13.4;
      const closedAmount = Math.max(0, 1 - curLidOpen);
      const topShutterH = (closedAmount * eyeHeight * 0.62).toFixed(2);
      const botShutterH = (closedAmount * eyeHeight * 0.42).toFixed(2);
      const botY = (39.7 - Number(botShutterH)).toFixed(2);

      if (leftTopLidRef.current) leftTopLidRef.current.setAttribute('height', topShutterH);
      if (rightTopLidRef.current) rightTopLidRef.current.setAttribute('height', topShutterH);
      if (leftBotLidRef.current) {
        leftBotLidRef.current.setAttribute('height', botShutterH);
        leftBotLidRef.current.setAttribute('y', botY);
      }
      if (rightBotLidRef.current) {
        rightBotLidRef.current.setAttribute('height', botShutterH);
        rightBotLidRef.current.setAttribute('y', botY);
      }

      // Glowing aura & particles
      if (auraRef.current) {
        const pulse = 0.85 + 0.15 * Math.sin(elapsed * 0.0055);
        auraRef.current.style.opacity = (curEnergy * 0.92 * pulse).toFixed(3);
        auraRef.current.style.transform = `scale(${(0.86 + curEnergy * 0.24 * pulse).toFixed(3)})`;
      }

      for (let i = 0; i < seeds.length; i++) {
        const node = particleRefs.current[i];
        if (!node) continue;
        if (curEnergy < 0.015) {
          node.setAttribute('opacity', '0');
          continue;
        }
        const frame = sampleParticleFrame(seeds[i], elapsed, curEnergy);
        node.setAttribute(
          'transform',
          `translate(${(32 + frame.x).toFixed(2)} ${(34 + frame.y).toFixed(2)}) scale(${frame.scale.toFixed(2)})`
        );
        node.setAttribute('opacity', frame.opacity.toFixed(3));
      }

      rafId = requestAnimationFrame(applyFrame);
    };

    rafId = requestAnimationFrame(applyFrame);
    return () => cancelAnimationFrame(rafId);
  }, [seeds]);

  // Expand SVG canvas slightly when particles are possible so particles never clip
  const isLarge = size >= 36;
  const particleViewScale = isLarge ? 1.48 : 1.15;
  const wrapperPx = Math.round(size * particleViewScale);

  const auraBackground =
    agentState === 'teaching'
      ? 'radial-gradient(circle, rgba(56,189,248,0.48) 0%, rgba(109,74,255,0.32) 50%, transparent 74%)'
      : agentState === 'listening'
        ? 'radial-gradient(circle, rgba(244,63,94,0.45) 0%, rgba(139,92,246,0.28) 50%, transparent 74%)'
        : agentState === 'success'
          ? 'radial-gradient(circle, rgba(16,185,129,0.42) 0%, rgba(139,92,246,0.25) 50%, transparent 74%)'
          : 'radial-gradient(circle, rgba(139,92,246,0.52) 0%, rgba(196,90,134,0.28) 48%, transparent 74%)';

  return (
    <div
      ref={containerRef}
      data-testid="hush-mascot"
      data-mood={effectiveMood}
      data-agent-state={agentState ?? effectiveMood}
      data-processing={effectiveMood === 'processing' ? 'true' : 'false'}
      className={`relative inline-flex items-center justify-center select-none shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Glowing radial aura behind mascot when processing */}
      <div
        ref={auraRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-45%] rounded-full"
        style={{
          opacity: 0,
          background: auraBackground,
          filter: 'blur(8px)',
        }}
      />

      {/* Processing thinking speech bubble */}
      {showBubble && (
        <div
          data-testid="mascot-thinking-bubble"
          aria-hidden="true"
          className="pointer-events-none absolute -top-3.5 -left-2 z-20 flex items-center gap-[3px] rounded-full bg-white px-2 py-1 shadow-md"
        >
          <span className="hush-thinking-dot h-1 w-1 rounded-full bg-[#6d4aff]" />
          <span className="hush-thinking-dot h-1 w-1 rounded-full bg-[#6d4aff]" />
          <span className="hush-thinking-dot h-1 w-1 rounded-full bg-[#6d4aff]" />
        </div>
      )}

      {/* Oversized SVG overlay for crisp particles + mascot head */}
      <svg
        width={wrapperPx}
        height={wrapperPx}
        viewBox="-14 -14 92 92"
        className="pointer-events-none relative z-10 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={leftClipId}>
            <path d="M17.5 33c0-3.8 2.6-6.3 6.2-6.3 3.4 0 5.6 2.5 5.6 6.1 0 3.7-2.4 6.2-5.9 6.2-3.5 0-5.9-2.4-5.9-6z" />
          </clipPath>
          <clipPath id={rightClipId}>
            <path d="M34.7 32.8c0-3.6 2.2-6.1 5.6-6.1 3.6 0 6.2 2.5 6.2 6.3 0 3.6-2.4 6-5.9 6-3.5 0-5.9-2.5-5.9-6.2z" />
          </clipPath>
          <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="45%" stopColor="currentColor" stopOpacity="0.85" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={bodyGradId} x1="16" y1="12" x2="48" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7c5bff" />
            <stop offset="100%" stopColor="#5b36f2" />
          </linearGradient>
        </defs>

        {/* Glowing animated particles layer */}
        <g data-testid="mascot-particles">
          {seeds.map((seed, idx) => (
            <g
              key={seed.id}
              ref={(el) => {
                particleRefs.current[idx] = el;
              }}
              opacity="0"
              style={{ color: seed.color }}
            >
              {/* Soft outer halo */}
              <circle r={seed.size * 2.1} fill={`url(#${glowGradId})`} opacity="0.6" />
              {seed.kind === 'star' ? (
                <path
                  d={`M 0 ${-seed.size * 1.4} Q 0 0 ${seed.size * 1.4} 0 Q 0 0 0 ${seed.size * 1.4} Q 0 0 ${-seed.size * 1.4} 0 Q 0 0 0 ${-seed.size * 1.4} Z`}
                  fill="#ffffff"
                />
              ) : (
                <circle r={seed.size * 0.72} fill="#ffffff" />
              )}
            </g>
          ))}
        </g>

        {/* Cat spirit head + ears + collar + eyes */}
        <g ref={headGroupRef}>
          {/* Left & Right cat ears + rounded head */}
          <path
            d="M15.2 25.5 L12.5 13.6 Q12.1 11.4 14.3 12.2 L24.5 16.8 A18 18 0 0 1 39.5 16.8 L49.7 12.2 Q51.9 11.4 51.5 13.6 L48.8 25.5 C51.6 29.2 52.8 34.4 51.4 39.8 C49.3 47.4 41.5 51.8 32 51.8 C22.5 51.8 14.7 47.4 12.6 39.8 C11.2 34.4 12.4 29.2 15.2 25.5 Z"
            fill={`url(#${bodyGradId})`}
          />

          {/* Soft inner ear details */}
          <path d="M16.2 22.8 L14.9 16.1 L21.4 19.2 Z" fill="#9b82ff" opacity="0.55" />
          <path d="M47.8 22.8 L49.1 16.1 L42.6 19.2 Z" fill="#9b82ff" opacity="0.55" />

          {/* Collar band + golden charm matching reference screenshots */}
          <path
            d="M23.2 49.4 Q32 53.2 40.8 49.4 Q39.4 52.8 32 53.6 Q24.6 52.8 23.2 49.4 Z"
            fill="#4324c4"
          />
          <circle cx="32" cy="53.7" r="2.6" fill="#fbbf24" stroke="#4324c4" strokeWidth="0.9" />
          <circle cx="32" cy="53.9" r="0.7" fill="#92400e" />

          {/* Left Eye */}
          <g clipPath={`url(#${leftClipId})`}>
            <path
              d="M17.5 33c0-3.8 2.6-6.3 6.2-6.3 3.4 0 5.6 2.5 5.6 6.1 0 3.7-2.4 6.2-5.9 6.2-3.5 0-5.9-2.4-5.9-6z"
              fill="#ffffff"
            />
            <g ref={leftPupilRef}>
              <ellipse cx="23.6" cy="33.1" rx="2.9" ry="3.6" fill="#171036" />
              <circle cx="22.4" cy="31.5" r="1.05" fill="#ffffff" />
              <circle cx="24.7" cy="34.4" r="0.45" fill="#ffffff" opacity="0.7" />
            </g>
            <rect
              ref={leftTopLidRef}
              x="16.5"
              y="26.2"
              width="14"
              height="0"
              fill="#6d4aff"
            />
            <rect
              ref={leftBotLidRef}
              x="16.5"
              y="39.7"
              width="14"
              height="0"
              fill="#6d4aff"
            />
          </g>

          {/* Right Eye */}
          <g clipPath={`url(#${rightClipId})`}>
            <path
              d="M34.7 32.8c0-3.6 2.2-6.1 5.6-6.1 3.6 0 6.2 2.5 6.2 6.3 0 3.6-2.4 6-5.9 6-3.5 0-5.9-2.5-5.9-6.2z"
              fill="#ffffff"
            />
            <g ref={rightPupilRef}>
              <ellipse cx="40.4" cy="33.1" rx="2.9" ry="3.6" fill="#171036" />
              <circle cx="39.2" cy="31.5" r="1.05" fill="#ffffff" />
              <circle cx="41.5" cy="34.4" r="0.45" fill="#ffffff" opacity="0.7" />
            </g>
            <rect
              ref={rightTopLidRef}
              x="33.5"
              y="26.2"
              width="14"
              height="0"
              fill="#6d4aff"
            />
            <rect
              ref={rightBotLidRef}
              x="33.5"
              y="39.7"
              width="14"
              height="0"
              fill="#6d4aff"
            />
          </g>

          {/* Tiny cute nose + mouth */}
          <path d="M30.9 39.2 L33.1 39.2 L32 40.5 Z" fill="#e9d8fd" />
          <path
            d="M29.4 42.1 Q32 43.8 34.6 42.1"
            stroke="#241654"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </svg>
    </div>
  );
};

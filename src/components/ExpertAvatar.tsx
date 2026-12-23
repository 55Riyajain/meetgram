import React, { useEffect, useRef } from 'react';
import type { ExpertAgent } from '../types';

interface ExpertAvatarProps {
  agent: ExpertAgent;
  analyserNode: AnalyserNode | null;
  isSpeaking: boolean;
}

function getAgentAccent(agent: ExpertAgent): { bgTop: string; bgBottom: string; accent: string; accentSoft: string } {
  switch (agent.id) {
    case 'healthcare_aarav':
      return { bgTop: '#0B1620', bgBottom: '#0F2933', accent: '#14B8A6', accentSoft: '#5EEAD4' };
    case 'healthcare_meera':
      return { bgTop: '#0C171E', bgBottom: '#112E30', accent: '#2DD4BF', accentSoft: '#99F6E4' };
    case 'fitness_rohan':
      return { bgTop: '#0C171A', bgBottom: '#0F2F28', accent: '#10B981', accentSoft: '#6EE7B7' };
    case 'interview_vikram':
      return { bgTop: '#0B1220', bgBottom: '#16243D', accent: '#38BDF8', accentSoft: '#7DD3FC' };
    case 'interview_ananya':
      return { bgTop: '#0F1522', bgBottom: '#192638', accent: '#FBBF24', accentSoft: '#FDE68A' };
    case 'dsa_kavita':
      return { bgTop: '#0D1224', bgBottom: '#17203F', accent: '#22D3EE', accentSoft: '#67E8F9' };
    case 'coding_arjun':
      return { bgTop: '#0A131C', bgBottom: '#122733', accent: '#34D399', accentSoft: '#6EE7B7' };
    default:
      return agent.domain === 'healthcare'
        ? { bgTop: '#0B1620', bgBottom: '#0F2933', accent: '#14B8A6', accentSoft: '#5EEAD4' }
        : { bgTop: '#0B1220', bgBottom: '#16243D', accent: '#38BDF8', accentSoft: '#7DD3FC' };
  }
}

export const ExpertAvatar: React.FC<ExpertAvatarProps> = ({ agent, analyserNode, isSpeaking }) => {
  const outerRingRef = useRef<HTMLDivElement | null>(null);
  const innerRingRef = useRef<HTMLDivElement | null>(null);
  const orbRef = useRef<HTMLDivElement | null>(null);
  const barsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const isSpeakingRef = useRef(isSpeaking);
  const analyserRef = useRef<AnalyserNode | null>(analyserNode);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    analyserRef.current = analyserNode;
  }, [analyserNode]);

  useEffect(() => {
    let rafId = 0;
    let smoothedAmp = 0;
    const freqData = new Uint8Array(64);
    const barCount = 12;

    const animate = (now: number) => {
      const t = now * 0.001;
      let rawAmp = 0;

      const node = analyserRef.current;
      if (node && isSpeakingRef.current) {
        node.getByteFrequencyData(freqData);
        let sum = 0;
        const bins = Math.min(20, freqData.length);
        for (let i = 1; i < bins; i++) sum += freqData[i];
        rawAmp = sum / Math.max(1, bins - 1) / 255;
      } else if (isSpeakingRef.current) {
        rawAmp = 0.25 + 0.18 * Math.abs(Math.sin(t * 7.2)) * Math.abs(Math.cos(t * 2.9));
      }

      const lerpRate = rawAmp > smoothedAmp ? 0.35 : 0.16;
      smoothedAmp += (rawAmp - smoothedAmp) * lerpRate;

      const idleFloat = Math.sin(t * 1.8) * 3.5;
      const speakScale = 1 + smoothedAmp * 0.065;

      if (orbRef.current) {
        orbRef.current.style.transform = `translateY(${idleFloat.toFixed(2)}px) scale(${speakScale.toFixed(3)})`;
      }
      if (innerRingRef.current) {
        const ringScale = 1.04 + smoothedAmp * 0.22;
        const opacity = 0.22 + smoothedAmp * 0.55;
        innerRingRef.current.style.transform = `scale(${ringScale.toFixed(3)})`;
        innerRingRef.current.style.opacity = opacity.toFixed(3);
      }
      if (outerRingRef.current) {
        const outerScale = 1.12 + Math.sin(t * 1.4) * 0.03 + smoothedAmp * 0.34;
        const opacity = 0.1 + smoothedAmp * 0.38;
        outerRingRef.current.style.transform = `scale(${outerScale.toFixed(3)})`;
        outerRingRef.current.style.opacity = opacity.toFixed(3);
      }

      for (let i = 0; i < barCount; i++) {
        const bar = barsRef.current[i];
        if (!bar) continue;
        let binVal = 0;
        if (node && isSpeakingRef.current) {
          binVal = (freqData[i + 1] || 0) / 255;
        } else if (isSpeakingRef.current) {
          binVal = 0.22 + 0.55 * Math.abs(Math.sin(t * 6.5 + i * 0.72));
        } else {
          binVal = 0.08 + 0.05 * Math.sin(t * 2.1 + i * 0.65);
        }
        const hPx = Math.max(4, Math.round(4 + binVal * 26));
        bar.style.height = `${hPx}px`;
        bar.style.opacity = (isSpeakingRef.current ? 0.55 + binVal * 0.45 : 0.32).toFixed(2);
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const palette = getAgentAccent(agent);

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background: `radial-gradient(circle at 50% 44%, ${palette.accent}24 0%, ${palette.bgBottom} 52%, ${palette.bgTop} 100%)`,
      }}
      aria-label={`${agent.name} interactive AI avatar`}
    >
      {/* Subtle geometric orbit backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: `radial-gradient(${palette.accentSoft}40 1px, transparent 1px)`,
          backgroundSize: '28px 28px',
        }}
      />

      {/* Audio-reactive concentric AI rings + stylized 3D agent emblem */}
      <div className="relative flex items-center justify-center w-44 h-44 sm:w-52 sm:h-52">
        <div
          ref={outerRingRef}
          className="absolute inset-0 rounded-full border"
          style={{
            borderColor: palette.accentSoft,
            boxShadow: `0 0 42px ${palette.accent}33`,
          }}
        />
        <div
          ref={innerRingRef}
          className="absolute inset-3 rounded-full border-2"
          style={{
            borderColor: palette.accent,
            boxShadow: `0 0 28px ${palette.accent}55, inset 0 0 20px ${palette.accent}22`,
          }}
        />
        <div
          ref={orbRef}
          className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-3xl overflow-hidden shadow-2xl border border-white/20 bg-slate-900/70 transition-shadow duration-200"
          style={{
            boxShadow: isSpeaking
              ? `0 0 38px ${palette.accent}66, 0 18px 40px rgba(0,0,0,0.45)`
              : `0 18px 36px rgba(0,0,0,0.45)`,
          }}
        >
          <img
            src={agent.avatarUrl}
            alt={agent.name}
            className="w-full h-full object-cover"
            draggable={false}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(255,255,255,0.12) 0%, transparent 45%, ${palette.bgTop}55 100%)`,
            }}
          />
        </div>
      </div>

      {/* Live voice spectrum bars */}
      <div className="relative mt-2 h-8 flex items-center justify-center gap-1.5" aria-hidden="true">
        {Array.from({ length: 12 }).map((_, idx) => (
          <span
            key={idx}
            ref={(el) => {
              barsRef.current[idx] = el;
            }}
            className="w-1 rounded-full transition-[opacity] duration-150"
            style={{
              height: '6px',
              backgroundColor: idx % 2 === 0 ? palette.accent : palette.accentSoft,
            }}
          />
        ))}
      </div>
    </div>
  );
};

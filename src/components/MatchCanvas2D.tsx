import { useEffect, useRef } from 'react';
import type { Club, MatchKeyframe, VisualQuality } from '../engine/types';

interface MatchCanvas2DProps {
  keyframes: MatchKeyframe[];
  frameFloatRef: React.MutableRefObject<number>;
  homeClub: Club;
  awayClub: Club;
  showShape: boolean;
  zoomFollowBall: boolean;
  reducedMotion: boolean;
  visualQuality: VisualQuality;
}

export function MatchCanvas2D({
  keyframes,
  frameFloatRef,
  homeClub,
  awayClub,
  showShape,
  zoomFollowBall,
  reducedMotion,
  visualQuality,
}: MatchCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const render = () => {
      const maxDpr = visualQuality === 'low' ? 1 : visualQuality === 'medium' ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.max(1, Math.round(rect.width * dpr));
        canvas.height = Math.max(1, Math.round(rect.height * dpr));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;

      // Clear background
      ctx.fillStyle = '#0d4a26';
      ctx.fillRect(0, 0, w, h);

      // Camera transform (optional gentle follow-ball zoom)
      const kfCount = keyframes.length;
      const fIdx = kfCount > 0 ? Math.max(0, Math.min(kfCount - 1, frameFloatRef.current)) : 0;
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(kfCount - 1, i0 + 1);
      const t = reducedMotion ? 0 : fIdx - i0;
      const k0 = keyframes[i0];
      const k1 = keyframes[i1];

      const ballX = k0 && k1 ? lerp(k0.ballX, k1.ballX, t) : 50;
      const ballY = k0 && k1 ? lerp(k0.ballY, k1.ballY, t) : 50;
      const ballZ = k0 && k1 ? lerp(k0.ballZ, k1.ballZ, t) : 0;

      ctx.save();
      if (zoomFollowBall && !reducedMotion) {
        const zoom = 1.24;
        const focusX = (ballX / 100) * w;
        const focusY = (ballY / 100) * h;
        const tx = Math.max(w - w * zoom, Math.min(0, w / 2 - focusX * zoom));
        const ty = Math.max(h - h * zoom, Math.min(0, h / 2 - focusY * zoom));
        ctx.translate(tx, ty);
        ctx.scale(zoom, zoom);
      }

      // Mowed grass stripes
      const pad = 16;
      const pw = w - pad * 2;
      const ph = h - pad * 2;
      const stripes = visualQuality === 'low' ? 6 : 12;
      for (let s = 0; s < stripes; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#166534' : '#145a2f';
        ctx.fillRect(pad + (pw / stripes) * s, pad, pw / stripes + 0.5, ph);
      }

      // Pitch markings
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(pad, pad, pw, ph);

      // Halfway line & center circle
      ctx.beginPath();
      ctx.moveTo(pad + pw / 2, pad);
      ctx.lineTo(pad + pw / 2, pad + ph);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pad + pw / 2, pad + ph / 2, Math.min(pw, ph) * 0.145, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pad + pw / 2, pad + ph / 2, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes
      const boxW = pw * 0.16;
      const boxH = ph * 0.58;
      ctx.strokeRect(pad, pad + (ph - boxH) / 2, boxW, boxH);
      ctx.strokeRect(pad + pw - boxW, pad + (ph - boxH) / 2, boxW, boxH);

      // 6-yard boxes
      const smW = pw * 0.055;
      const smH = ph * 0.28;
      ctx.strokeRect(pad, pad + (ph - smH) / 2, smW, smH);
      ctx.strokeRect(pad + pw - smW, pad + (ph - smH) / 2, smW, smH);

      // Goals
      const goalH = ph * 0.14;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(pad - 6, pad + (ph - goalH) / 2, 6, goalH);
      ctx.fillRect(pad + pw, pad + (ph - goalH) / 2, 6, goalH);

      const mapX = (x: number) => pad + (x / 100) * pw;
      const mapY = (y: number) => pad + (y / 100) * ph;

      if (k0 && k1) {
        const buildPts = (cur: MatchKeyframe['home'], next: MatchKeyframe['home']) => {
          const nextById = new Map(next.map((p) => [p.id, p]));
          return cur.map((p) => {
            const p1 = nextById.get(p.id) ?? p;
            return {
              ...p,
              sx: mapX(lerp(p.x, p1.x, t)),
              sy: mapY(lerp(p.y, p1.y, t)),
              vx: mapX(p1.x) - mapX(p.x),
              vy: mapY(p1.y) - mapY(p.y),
            };
          });
        };
        const homePts = buildPts(k0.home, k1.home);
        const awayPts = buildPts(k0.away, k1.away);
        const now = performance.now() / 1000;
        const pulse = reducedMotion ? 0.65 : (Math.sin(now * 6) + 1) / 2;

        // Optional tactical shape connector lines
        if (showShape) {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          for (const group of [homePts.slice(1, 5), homePts.slice(5, 8), homePts.slice(8)]) {
            if (group.length < 2) continue;
            ctx.beginPath();
            group.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(56,189,248,0.22)';
          for (const group of [awayPts.slice(1, 5), awayPts.slice(5, 8), awayPts.slice(8)]) {
            if (group.length < 2) continue;
            ctx.beginPath();
            group.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
            ctx.stroke();
          }
        }

        const allPts = [...homePts, ...awayPts];
        const actorPt = k0.actorId ? allPts.find((p) => p.id === k0.actorId) : undefined;
        const targetPt = k0.targetId ? allPts.find((p) => p.id === k0.targetId) : undefined;
        const eventType = k0.eventType;
        const ballPx = mapX(ballX);
        const ballPy = mapY(ballY);

        // Action trajectory lines derived from the simulation event attached to the keyframe
        if (eventType && eventType !== 'kickoff' && eventType !== 'halftime' && eventType !== 'fulltime') {
          const isPassAction = eventType === 'pass' || eventType === 'through_ball' || eventType === 'cross';
          const isShotAction =
            eventType === 'goal' || eventType === 'penalty_scored' || eventType === 'penalty_missed' ||
            eventType === 'shot_saved' || eventType === 'shot_blocked' || eventType === 'shot_missed';
          if (isPassAction && targetPt) {
            ctx.save();
            ctx.strokeStyle = eventType === 'cross' ? 'rgba(250,204,21,0.6)' : 'rgba(255,255,255,0.5)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash(eventType === 'through_ball' ? [6, 4] : [3, 4]);
            ctx.lineDashOffset = reducedMotion ? 0 : -now * 18;
            ctx.beginPath();
            ctx.moveTo(ballPx, ballPy);
            ctx.lineTo(targetPt.sx, targetPt.sy);
            ctx.stroke();
            ctx.restore();
          } else if (isShotAction) {
            const goalX = k0.possession === 'home' ? mapX(100) : mapX(0);
            const goalY = mapY(50);
            ctx.save();
            ctx.strokeStyle = eventType === 'goal' || eventType === 'penalty_scored' ? 'rgba(250,204,21,0.85)' : 'rgba(248,113,113,0.7)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 3]);
            ctx.lineDashOffset = reducedMotion ? 0 : -now * 26;
            ctx.beginPath();
            ctx.moveTo(ballPx, ballPy);
            ctx.lineTo(goalX, goalY);
            ctx.stroke();
            ctx.restore();
          } else if (eventType === 'dribble') {
            ctx.save();
            ctx.strokeStyle = 'rgba(56,189,248,0.55)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 4]);
            ctx.lineDashOffset = reducedMotion ? 0 : -now * 16;
            ctx.beginPath();
            ctx.moveTo(mapX(k0.ballX), mapY(k0.ballY));
            ctx.lineTo(ballPx, ballPy);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Event highlight rings around the actor and target
        if (actorPt) {
          const ringColor =
            eventType === 'yellow_card' ? 'rgba(250,204,21,0.9)' :
            eventType === 'red_card' ? 'rgba(239,68,68,0.95)' :
            eventType === 'foul' ? 'rgba(249,115,22,0.85)' :
            eventType === 'tackle' || eventType === 'interception' || eventType === 'clearance' ? 'rgba(56,189,248,0.85)' :
            eventType === 'substitution' || eventType === 'injury' ? 'rgba(167,139,250,0.85)' :
            'rgba(255,255,255,0.6)';
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(actorPt.sx, actorPt.sy, 12.5 + pulse * 2.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (targetPt && targetPt !== actorPt) {
          ctx.strokeStyle = 'rgba(56,189,248,0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(targetPt.sx, targetPt.sy, 12, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Goal celebration / key-event pulse rings
        if (k0.phase === 'celebration') {
          const burst = reducedMotion ? 0.4 : (now * 1.4) % 1;
          ctx.strokeStyle = `rgba(250,204,21,${(1 - burst) * 0.85})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(ballPx, ballPy, 20 + burst * 22, 0, Math.PI * 2);
          ctx.stroke();
        }

        const drawTeam = (pts: typeof homePts, primary: string, textColor: string, gkColor: string) => {
          for (const pt of pts) {
            // Motion trail when sprinting between frames
            if (!reducedMotion && visualQuality !== 'low') {
              const speedPx = Math.hypot(pt.vx, pt.vy);
              if (speedPx > 3) {
                const trail = Math.min(14, speedPx * 0.35);
                const len = Math.hypot(pt.vx, pt.vy) || 1;
                ctx.strokeStyle = `${primary}55`;
                ctx.lineWidth = 7;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(pt.sx, pt.sy);
                ctx.lineTo(pt.sx - (pt.vx / len) * trail, pt.sy - (pt.vy / len) * trail);
                ctx.stroke();
                ctx.lineCap = 'butt';
              }
            }
            // Soft shadow (skipped on low quality)
            if (visualQuality !== 'low') {
              ctx.fillStyle = 'rgba(0,0,0,0.28)';
              ctx.beginPath();
              ctx.ellipse(pt.sx, pt.sy + 4, 8, 4.5, 0, 0, Math.PI * 2);
              ctx.fill();
            }

            // Player body circle
            ctx.fillStyle = pt.pos === 'GK' ? gkColor : primary;
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy, 9.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            // Shirt number
            ctx.fillStyle = pt.pos === 'GK' ? '#0f172a' : textColor;
            ctx.font = 'bold 9px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(pt.num), pt.sx, pt.sy + 0.5);
          }
        };

        drawTeam(homePts, homeClub.crest.primaryColor, '#ffffff', '#facc15');
        drawTeam(awayPts, awayClub.crest.primaryColor === homeClub.crest.primaryColor ? '#0284c7' : awayClub.crest.primaryColor, '#ffffff', '#a3e635');
      }

      // Ball with height shadow
      const bx = mapX(ballX);
      const by = mapY(ballY);
      const arcOffset = ballZ * 10;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(bx, by + 2, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by - arcOffset, 4.6 + ballZ * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [keyframes, frameFloatRef, homeClub, awayClub, showShape, zoomFollowBall, reducedMotion, visualQuality]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="match-pitch-canvas"
      className="w-full aspect-[16/10] rounded-xl border border-emerald-900/60 block bg-[#0d4a26]"
    />
  );
}

import { useEffect, useRef } from 'react';
import type { Club, MatchKeyframe, VisualQuality } from '../engine/types';

interface MatchCanvas2DProps {
  keyframes: MatchKeyframe[];
  frameFloatRef: React.MutableRefObject<number>;
  homeClub: Club;
  awayClub: Club;
  zoomFollowBall: boolean;
  reducedMotion: boolean;
  visualQuality: VisualQuality;
}

interface SmoothEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  stride: number;
}

const smoothstep = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

export function MatchCanvas2D({
  keyframes,
  frameFloatRef,
  homeClub,
  awayClub,
  zoomFollowBall,
  reducedMotion,
  visualQuality,
}: MatchCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const smoothPlayersRef = useRef<Map<string, SmoothEntity>>(new Map());
  const smoothBallRef = useRef<{ x: number; y: number; z: number; trail: Array<{ x: number; y: number }> }>({
    x: 50,
    y: 50,
    z: 0,
    trail: [],
  });
  const camRef = useRef<{ x: number; y: number }>({ x: 50, y: 50 });

  useEffect(() => {
    smoothPlayersRef.current.clear();
    smoothBallRef.current = { x: 50, y: 50, z: 0, trail: [] };
    camRef.current = { x: 50, y: 50 };
  }, [keyframes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const render = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowTs - lastTs) / 1000));
      lastTs = nowTs;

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

      // Outer stadium turf surround
      ctx.fillStyle = '#0e3c22';
      ctx.fillRect(0, 0, w, h);

      const kfCount = keyframes.length;
      const fIdx = kfCount > 0 ? Math.max(0, Math.min(kfCount - 1, frameFloatRef.current)) : 0;
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(kfCount - 1, i0 + 1);
      const rawT = fIdx - i0;
      const t = reducedMotion ? 0 : smoothstep(rawT);
      const k0 = keyframes[i0];
      const k1 = keyframes[i1];

      const targetBallX = k0 && k1 ? lerp(k0.ballX, k1.ballX, t) : 50;
      const targetBallY = k0 && k1 ? lerp(k0.ballY, k1.ballY, t) : 50;
      const targetBallZ = k0 && k1 ? lerp(k0.ballZ, k1.ballZ, t) : 0;

      // Smooth ball interpolation (snaps cleanly on big resets/seeks)
      const ballState = smoothBallRef.current;
      const ballDist = Math.hypot(targetBallX - ballState.x, targetBallY - ballState.y);
      if (reducedMotion || ballDist > 34) {
        ballState.x = targetBallX;
        ballState.y = targetBallY;
        ballState.z = targetBallZ;
        ballState.trail = [];
      } else {
        const bFactor = 1 - Math.exp(-13 * dt);
        ballState.x = lerp(ballState.x, targetBallX, bFactor);
        ballState.y = lerp(ballState.y, targetBallY, bFactor);
        ballState.z = lerp(ballState.z, targetBallZ, bFactor);
        if (ballDist > 1.2 && visualQuality !== 'low') {
          ballState.trail.push({ x: ballState.x, y: ballState.y });
          if (ballState.trail.length > 7) ballState.trail.shift();
        } else if (ballState.trail.length > 0) {
          ballState.trail.shift();
        }
      }

      // Smooth camera follow
      const camFactor = 1 - Math.exp(-4.2 * dt);
      camRef.current.x = lerp(camRef.current.x, ballState.x, camFactor);
      camRef.current.y = lerp(camRef.current.y, ballState.y, camFactor);

      ctx.save();
      if (zoomFollowBall && !reducedMotion) {
        const zoom = 1.22;
        const focusX = (camRef.current.x / 100) * w;
        const focusY = (camRef.current.y / 100) * h;
        const tx = Math.max(w - w * zoom, Math.min(0, w / 2 - focusX * zoom));
        const ty = Math.max(h - h * zoom, Math.min(0, h / 2 - focusY * zoom));
        ctx.translate(tx, ty);
        ctx.scale(zoom, zoom);
      }

      const pad = 16;
      const pw = w - pad * 2;
      const ph = h - pad * 2;

      // Mowed grass stripes (matte realistic pitch palette)
      const stripes = visualQuality === 'low' ? 8 : 12;
      for (let s = 0; s < stripes; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#186037' : '#14532f';
        ctx.fillRect(pad + (pw / stripes) * s, pad, pw / stripes + 0.6, ph);
      }

      // Subtle turf vignette
      if (visualQuality !== 'low') {
        const vg = ctx.createRadialGradient(w / 2, h / 2, pw * 0.25, w / 2, h / 2, pw * 0.72);
        vg.addColorStop(0, 'rgba(255,255,255,0.03)');
        vg.addColorStop(1, 'rgba(0,0,0,0.16)');
        ctx.fillStyle = vg;
        ctx.fillRect(pad, pad, pw, ph);
      }

      // Crisp chalk pitch markings
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad, pad, pw, ph);

      // Halfway line & center circle
      ctx.beginPath();
      ctx.moveTo(pad + pw / 2, pad);
      ctx.lineTo(pad + pw / 2, pad + ph);
      ctx.stroke();

      const centerR = Math.min(pw, ph) * 0.145;
      ctx.beginPath();
      ctx.arc(pad + pw / 2, pad + ph / 2, centerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
      ctx.beginPath();
      ctx.arc(pad + pw / 2, pad + ph / 2, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes & penalty arcs
      const boxW = pw * 0.16;
      const boxH = ph * 0.58;
      const boxTop = pad + (ph - boxH) / 2;
      ctx.strokeRect(pad, boxTop, boxW, boxH);
      ctx.strokeRect(pad + pw - boxW, boxTop, boxW, boxH);

      const penSpotOffset = pw * 0.11;
      const arcR = Math.min(pw, ph) * 0.125;
      ctx.beginPath();
      ctx.arc(pad + penSpotOffset, pad + ph / 2, arcR, -0.64, 0.64);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pad + pw - penSpotOffset, pad + ph / 2, arcR, Math.PI - 0.64, Math.PI + 0.64);
      ctx.stroke();

      ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
      ctx.beginPath();
      ctx.arc(pad + penSpotOffset, pad + ph / 2, 2, 0, Math.PI * 2);
      ctx.arc(pad + pw - penSpotOffset, pad + ph / 2, 2, 0, Math.PI * 2);
      ctx.fill();

      // 6-yard boxes
      const smW = pw * 0.055;
      const smH = ph * 0.28;
      ctx.strokeRect(pad, pad + (ph - smH) / 2, smW, smH);
      ctx.strokeRect(pad + pw - smW, pad + (ph - smH) / 2, smW, smH);

      // Corner arcs
      const cR = 7;
      ctx.beginPath();
      ctx.arc(pad, pad, cR, 0, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pad + pw, pad, cR, Math.PI / 2, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pad, pad + ph, cR, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pad + pw, pad + ph, cR, Math.PI, Math.PI * 1.5);
      ctx.stroke();

      // Goals with clean net shading
      const goalH = ph * 0.145;
      const goalTop = pad + (ph - goalH) / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 1;
      ctx.fillRect(pad - 7, goalTop, 7, goalH);
      ctx.strokeRect(pad - 7, goalTop, 7, goalH);
      ctx.fillRect(pad + pw, goalTop, 7, goalH);
      ctx.strokeRect(pad + pw, goalTop, 7, goalH);

      const mapX = (x: number) => pad + (x / 100) * pw;
      const mapY = (y: number) => pad + (y / 100) * ph;
      const bx = mapX(ballState.x);
      const by = mapY(ballState.y);

      if (k0 && k1) {
        const smoothMap = smoothPlayersRef.current;
        const now = nowTs / 1000;
        const pulse = reducedMotion ? 0.5 : (Math.sin(now * 5.2) + 1) / 2;

        const updatePts = (cur: MatchKeyframe['home'], next: MatchKeyframe['home'], side: 'home' | 'away') => {
          const nextById = new Map(next.map((p) => [p.id, p]));
          return cur.map((p) => {
            const p1 = nextById.get(p.id) ?? p;
            const tx = lerp(p.x, p1.x, t);
            const ty = lerp(p.y, p1.y, t);
            const isActor = k0.actorId === p.id;
            const isTarget = k0.targetId === p.id;
            const lambda = p.pos === 'GK' ? 8.5 : isActor ? 9.5 : isTarget ? 7.8 : 6.2;
            const existing = smoothMap.get(p.id);

            let ent: SmoothEntity;
            if (!existing || reducedMotion || Math.hypot(tx - existing.x, ty - existing.y) > 26) {
              const initAngle = side === 'home' ? 0 : Math.PI;
              ent = { x: tx, y: ty, vx: 0, vy: 0, angle: initAngle, stride: 0 };
              smoothMap.set(p.id, ent);
            } else {
              const f = 1 - Math.exp(-lambda * dt);
              const prevX = existing.x;
              const prevY = existing.y;
              existing.x = lerp(existing.x, tx, f);
              existing.y = lerp(existing.y, ty, f);
              existing.vx = (existing.x - prevX) / dt;
              existing.vy = (existing.y - prevY) / dt;
              const speed = Math.hypot(existing.vx, existing.vy);
              // Face movement direction when running, otherwise face the ball naturally
              const desiredAngle =
                speed > 1.8
                  ? Math.atan2(existing.vy, existing.vx)
                  : Math.atan2(ballState.y - existing.y, ballState.x - existing.x);
              existing.angle = lerpAngle(existing.angle, desiredAngle, 1 - Math.exp(-10 * dt));
              if (speed > 0.8) {
                existing.stride += dt * Math.min(18, speed * 1.4);
              }
              ent = existing;
            }

            return {
              ...p,
              sx: mapX(ent.x),
              sy: mapY(ent.y),
              speed: Math.hypot(ent.vx, ent.vy),
              angle: ent.angle,
              stride: ent.stride,
            };
          });
        };

        const homePts = updatePts(k0.home, k1.home, 'home');
        const awayPts = updatePts(k0.away, k1.away, 'away');
        const allPts = [...homePts, ...awayPts];
        const actorPt = k0.actorId ? allPts.find((p) => p.id === k0.actorId) : undefined;
        const targetPt = k0.targetId ? allPts.find((p) => p.id === k0.targetId) : undefined;
        const eventType = k0.eventType;

        // Subtle live shot/pass ball cue (NO static inter-player formation lines)
        if (eventType === 'goal' || eventType === 'penalty_scored' || eventType === 'shot_saved' || eventType === 'shot_missed' || eventType === 'shot_blocked') {
          const goalX = k0.possession === 'home' ? mapX(100) : mapX(0);
          const goalY = mapY(50);
          ctx.save();
          ctx.strokeStyle = eventType === 'goal' || eventType === 'penalty_scored' ? 'rgba(250,204,21,0.75)' : 'rgba(248,113,113,0.5)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.lineDashOffset = reducedMotion ? 0 : -now * 24;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(goalX, goalY);
          ctx.stroke();
          ctx.restore();
        } else if ((eventType === 'through_ball' || eventType === 'cross') && targetPt) {
          ctx.save();
          ctx.strokeStyle = 'rgba(248,250,252,0.34)';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([3, 5]);
          ctx.lineDashOffset = reducedMotion ? 0 : -now * 16;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(targetPt.sx, targetPt.sy);
          ctx.stroke();
          ctx.restore();
        }

        // Subtle active-ball ring around the player on the ball
        if (actorPt) {
          const ringColor =
            eventType === 'yellow_card' ? 'rgba(250,204,21,0.9)' :
            eventType === 'red_card' ? 'rgba(239,68,68,0.95)' :
            eventType === 'foul' ? 'rgba(249,115,22,0.85)' :
            'rgba(255,255,255,0.55)';
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(actorPt.sx, actorPt.sy, 12.2 + pulse * 1.8, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Goal celebration ripple
        if (k0.phase === 'celebration') {
          const burst = reducedMotion ? 0.35 : (now * 1.2) % 1;
          ctx.strokeStyle = `rgba(250,204,21,${(1 - burst) * 0.8})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(bx, by, 18 + burst * 26, 0, Math.PI * 2);
          ctx.stroke();
        }

        const drawTeam = (pts: typeof homePts, primary: string, textColor: string, gkColor: string) => {
          for (const pt of pts) {
            const bob = reducedMotion || pt.speed < 1.2 ? 0 : Math.sin(pt.stride) * Math.min(1.6, pt.speed * 0.08);
            const perpX = -Math.sin(pt.angle) * bob;
            const perpY = Math.cos(pt.angle) * bob;
            const px = pt.sx + perpX;
            const py = pt.sy + perpY;

            // Grounded contact shadow
            if (visualQuality !== 'low') {
              ctx.fillStyle = 'rgba(0,0,0,0.32)';
              ctx.beginPath();
              ctx.ellipse(px, py + 4.8, 8.2, 4.4, 0, 0, Math.PI * 2);
              ctx.fill();
            }

            // Shoulders / facing direction indicator (makes orientation read like real players)
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(pt.angle);
            ctx.fillStyle = pt.pos === 'GK' ? gkColor : primary;
            ctx.strokeStyle = 'rgba(255,255,255,0.88)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(-1, 0, 8.6, 10.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Subtle directional marker at front edge
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.beginPath();
            ctx.arc(8.2, 0, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Shirt number upright for legibility
            ctx.fillStyle = pt.pos === 'GK' ? '#0f172a' : textColor;
            ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(pt.num), px, py + 0.5);
          }
        };

        const awayPrimary = awayClub.crest.primaryColor.toLowerCase() === homeClub.crest.primaryColor.toLowerCase()
          ? '#2563eb'
          : awayClub.crest.primaryColor;
        drawTeam(homePts, homeClub.crest.primaryColor, '#ffffff', '#facc15');
        drawTeam(awayPts, awayPrimary, '#ffffff', '#a3e635');
      }

      // Short ball trail on passes/shots
      if (!reducedMotion && ballState.trail.length > 1) {
        for (let i = 0; i < ballState.trail.length; i++) {
          const p = ballState.trail[i];
          const alpha = (i / ballState.trail.length) * 0.35;
          ctx.fillStyle = `rgba(255,255,255,${alpha})`;
          ctx.beginPath();
          ctx.arc(mapX(p.x), mapY(p.y), 2 + (i / ballState.trail.length) * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Ball with height shadow
      const arcOffset = ballState.z * 11;
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.beginPath();
      ctx.ellipse(bx, by + 2.4, 4.4, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by - arcOffset, 4.4 + ballState.z * 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [keyframes, frameFloatRef, homeClub, awayClub, zoomFollowBall, reducedMotion, visualQuality]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="match-pitch-canvas"
      className="w-full aspect-[16/10] rounded-lg border border-emerald-950/80 block bg-[#0e3c22]"
    />
  );
}

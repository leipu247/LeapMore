import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { computeTurntablePose, normalizeOrbitDegrees, useHomeStageHotspots } from '../../data/homeBackdrop';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { useModelContext } from '../context';
import { useVehicleControls } from './controls';

interface PointerTrack {
  x: number;
  y: number;
  at: number;
}

const ANGLE_PRESETS = [0, 42, 180, 318] as const;

export type HotspotId = 'lock' | 'roof' | 'trunk' | 'tires';
export type ProjectedHotspots = Record<HotspotId, readonly [number, number]>;

function project2DStageHotspots(azimuth: number, pitch: number, zoom: number, landscape?: boolean): ProjectedHotspots {
  const pose = computeTurntablePose(azimuth, pitch, zoom);
  if (landscape) {
    const s = pose.clampedZoom;
    const scalePt = (x: number, y: number): readonly [number, number] => [
      Math.round((50 + (x - 50) * s) * 10) / 10,
      Math.round((56 + (y - 56) * s) * 10) / 10,
    ];
    return {
      lock: scalePt(50, 58),
      roof: scalePt(48, 48),
      trunk: scalePt(77, 53),
      tires: scalePt(40, 65),
    };
  }
  const rad = (pose.normalizedAzimuth * Math.PI) / 180;
  const sinA = Math.sin(rad);
  const sx = pose.flipX * pose.foreshortenX * pose.clampedZoom;
  const sy = pose.clampedZoom;
  const perspectiveX = (pose.tiltY / 23) * 2.4;
  const liftPct = (pose.liftY / 3.8) * 1.1;
  // Project (baseX, baseY, depthBias) around gimbal origin (50%, 58%)
  const mapPoint = (baseX: number, baseY: number, depthBias = 0): readonly [number, number] => {
    const x = 50 + (baseX - 50) * sx + perspectiveX + sinA * depthBias * pose.clampedZoom;
    const y = 58 + (baseY - 58) * sy + liftPct - Math.abs(sinA) * 0.6;
    return [
      Math.max(10, Math.min(90, Math.round(x * 10) / 10)),
      Math.max(20, Math.min(84, Math.round(y * 10) / 10)),
    ];
  };
  return {
    lock: mapPoint(51, 58, 2.2),
    roof: mapPoint(48.5, 48.5, 1.0),
    trunk: mapPoint(76.5, 52.5, -1.8),
    tires: mapPoint(39.5, 65, 2.0),
  };
}

export function HomeCarHotspots({
  azimuth = 0,
  pitch = 0,
  zoom = 1,
  landscape,
  points,
  iframeSpace = false,
  interacting = false,
  hidden = false,
}: {
  azimuth?: number;
  pitch?: number;
  zoom?: number;
  landscape?: boolean;
  points?: ProjectedHotspots | null;
  iframeSpace?: boolean;
  interacting?: boolean;
  hidden?: boolean;
}) {
  const m = useModelContext();
  const c = useVehicleControls();
  const [showHotspots] = useHomeStageHotspots();

  const resolvedPoints = useMemo(
    () => points ?? project2DStageHotspots(azimuth, pitch, zoom, landscape),
    [points, azimuth, pitch, zoom, landscape],
  );
  if (!showHotspots || hidden) return null;

  const hasTireAlert = m.tireAlerts.some(Boolean);

  const lockReason = !m.cabin.action(110)
    ? '当前车辆不支持远程车门锁控制'
    : c.reason('lock')?.[0];
  const windowReason = !c.canToggleWindow
    ? (c.reason('window')?.[0] ?? '当前状态暂不可远程调节车窗')
    : undefined;
  const trunkReason = !m.cabin.action(130)
    ? '当前车辆不支持远程后备箱控制'
    : c.reason('trunk')?.[0];

  const hotspots: {
    id: HotspotId;
    label: string;
    icon: IconName;
    x: number;
    y: number;
    active: boolean;
    tone?: 'emerald' | 'brand' | 'warn';
    blockedReason?: string;
    action: () => void;
  }[] = [
    {
      id: 'lock',
      label: c.locked === false ? '车门未锁 · 点击上锁' : '车门已锁 · 点击解锁',
      icon: c.locked === false ? 'doorUnlock' : 'doorLock',
      x: resolvedPoints.lock[0],
      y: resolvedPoints.lock[1],
      active: c.locked === false,
      blockedReason: lockReason,
      action: c.lock,
    },
    {
      id: 'roof',
      label: c.windowOpen || c.shadeOpen ? '车窗/遮阳已开 · 点击关闭' : '点击微开车窗透气',
      icon: c.windowOpen ? 'sideWindowVent' : 'sideWindow',
      x: resolvedPoints.roof[0],
      y: resolvedPoints.roof[1],
      active: c.windowOpen || c.shadeOpen === true,
      blockedReason: windowReason,
      action: () => c.setWindow(c.windowOpen ? 'closed' : 'vent'),
    },
    {
      id: 'trunk',
      label: c.trunk ? '后备箱已开 · 点击关闭' : '点击打开后备箱',
      icon: c.trunk ? 'tailgateOpen' : 'tailgate',
      x: resolvedPoints.trunk[0],
      y: resolvedPoints.trunk[1],
      active: c.trunk === true,
      blockedReason: trunkReason,
      action: c.toggleTrunk,
    },
    {
      id: 'tires',
      label: hasTireAlert ? '胎压异常 · 点击查看四轮胎压' : '点击查看四轮胎压',
      icon: 'tireWheel',
      x: resolvedPoints.tires[0],
      y: resolvedPoints.tires[1],
      active: hasTireAlert,
      tone: 'warn',
      action: () => window.dispatchEvent(new CustomEvent('leap-open-tires')),
    },
  ];

  return (
    <div
      className="home-car-hotspots"
      data-iframe-space={iframeSpace || undefined}
      data-interacting={interacting || undefined}
      role="group"
      aria-label="车身触控热点"
    >
      {hotspots.map(pin => (
        <button
          key={pin.id}
          type="button"
          className="home-car-hotspot"
          data-active={pin.active || undefined}
          data-tone={pin.tone}
          data-blocked={pin.blockedReason ? 'true' : undefined}
          aria-disabled={pin.blockedReason ? true : undefined}
          aria-label={pin.label}
          title={pin.blockedReason ? `${pin.label}（${pin.blockedReason}）` : pin.label}
          style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
          onClick={() => {
            if (pin.blockedReason) {
              m.setToast(pin.blockedReason);
              return;
            }
            pin.action();
          }}
        >
          <Icon name={pin.icon} size={pin.icon === 'tireWheel' ? 15 : 13} />
        </button>
      ))}
    </div>
  );
}

export function InteractiveCarStage({
  image,
  landscape,
  baseScale = 1,
  baseOffsetY = 0,
  active,
  onImageError,
}: {
  image: string;
  landscape?: boolean;
  baseScale?: number;
  baseOffsetY?: number;
  active: boolean;
  onImageError: () => void;
}) {
  const m = useModelContext();
  const c = useVehicleControls();
  const [showHotspots, setShowHotspots] = useHomeStageHotspots();

  const stageRef = useRef<HTMLDivElement>(null);
  const [azimuth, setAzimuth] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [autoSpin, setAutoSpin] = useState(false);
  const [dragging, setDragging] = useState(false);

  const stateRef = useRef({ azimuth: 0, pitch: 0, zoom: 1 });
  stateRef.current = { azimuth, pitch, zoom };

  const pointersRef = useRef(new Map<number, PointerTrack>());
  const velocityRef = useRef({ vx: 0, vy: 0, at: 0 });
  const rafRef = useRef<number>(0);
  const lastTapRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const movedRef = useRef(false);

  const stopAnimation = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const animateToPose = useCallback(
    (targetAzimuth: number, targetPitch = 0, targetZoom = 1) => {
      stopAnimation();
      setAutoSpin(false);
      const startAz = stateRef.current.azimuth;
      const currentNorm = normalizeOrbitDegrees(startAz);
      const targetNorm = normalizeOrbitDegrees(targetAzimuth);
      let deltaAz = targetNorm - currentNorm;
      if (deltaAz > 180) deltaAz -= 360;
      if (deltaAz < -180) deltaAz += 360;
      const startPitch = stateRef.current.pitch;
      const startZoom = stateRef.current.zoom;
      const startTime = performance.now();
      const duration = 360;

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        const ease = 1 - (1 - t) ** 3;
        setAzimuth(startAz + deltaAz * ease);
        setPitch(startPitch + (targetPitch - startPitch) * ease);
        setZoom(startZoom + (targetZoom - startZoom) * ease);
        if (t < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = 0;
        }
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [stopAnimation],
  );

  useEffect(() => {
    if (!autoSpin || !active || dragging) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAutoSpin(false);
      return;
    }
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      setAzimuth(prev => prev + dt * 0.032);
      setPitch(prev => prev * 0.94);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [autoSpin, active, dragging]);

  useEffect(() => {
    if (!active) {
      stopAnimation();
      setAutoSpin(false);
      setDragging(false);
    }
    return stopAnimation;
  }, [active, stopAnimation]);

  const pose = useMemo(() => computeTurntablePose(azimuth, pitch, zoom), [azimuth, pitch, zoom]);

  useEffect(() => {
    const host = stageRef.current?.closest<HTMLElement>('.vehicle-surfaces');
    if (!host) return;
    host.style.setProperty('--orbit-pan-x', `${pose.parallaxX}%`);
    host.style.setProperty('--orbit-pan-y', `${pose.parallaxY}%`);
    return () => {
      host.style.removeProperty('--orbit-pan-x');
      host.style.removeProperty('--orbit-pan-y');
    };
  }, [pose.parallaxX, pose.parallaxY]);

  const startInertia = useCallback(() => {
    stopAnimation();
    let { vx, vy } = velocityRef.current;
    if (Math.hypot(vx, vy) < 12) return;
    let last = performance.now();
    const coast = (now: number) => {
      const dt = Math.min(40, Math.max(1, now - last)) / 1000;
      last = now;
      const decay = Math.exp(-dt * 5.2);
      vx *= decay;
      vy *= decay;
      setAzimuth(prev => prev + vx * dt);
      setPitch(prev => Math.max(-12, Math.min(14, prev + vy * dt)));
      if (Math.hypot(vx, vy) > 5) {
        rafRef.current = requestAnimationFrame(coast);
      } else {
        rafRef.current = 0;
      }
    };
    rafRef.current = requestAnimationFrame(coast);
  }, [stopAnimation]);

  const isRotated = (pose.normalizedAzimuth > 4 && pose.normalizedAzimuth < 356) || Math.abs(pitch) > 2 || Math.abs(zoom - 1) > 0.03;
  const isCharging = m.current.charging === 'charging';
  const climateMode = c.climateOn ? (c.climate.temp >= 25 || c.climate.mode === 'heat' ? 'warm' : 'cool') : undefined;

  const cycleAngleOrReset = () => {
    if (isRotated) {
      animateToPose(0, 0, 1);
      return;
    }
    const nextIdx = (ANGLE_PRESETS.indexOf(0) + 1) % ANGLE_PRESETS.length;
    animateToPose(ANGLE_PRESETS[nextIdx] ?? 42, 4, 1.03);
  };

  const stageVars = {
    '--stage-sheen-x': `${pose.sheenOffsetPct}%`,
    '--stage-shadow-x': `${pose.shadowShiftPx}px`,
  } as CSSProperties;

  return (
    <div
      ref={stageRef}
      className="home-interactive-stage"
      data-dragging={dragging || undefined}
      data-spinning={autoSpin || undefined}
      data-charging={isCharging || undefined}
      data-climate={climateMode}
      style={stageVars}
    >
      {!landscape && (
        <div className="home-3d-plinth" aria-hidden="true">
          <div className="home-3d-shadow" />
          <div className="home-3d-ring-plane">
            <svg
              className="home-3d-ring-svg"
              viewBox="0 0 240 240"
              style={{ transform: `rotate(${pose.normalizedAzimuth}deg)` }}
            >
              <circle cx="120" cy="120" r="108" className="ring-track" />
              <circle cx="120" cy="120" r="96" className="ring-inner" strokeDasharray="3 9" />
              <path d="M120 7 L125 16 L115 16 Z" className="ring-heading" />
            </svg>
          </div>
        </div>
      )}

      <div
        className="model-orbit home-model-orbit home-stage-gesture"
        data-no-tab-swipe
        role="group"
        tabIndex={0}
        aria-label={`3D 互动车模展台，当前视角 ${pose.angleLabel}（${pose.normalizedAzimuth}°）`}
        aria-description="左右拖动 360 度旋转视角，上下微调俯仰，滚轮或双指缩放，双击复位。"
        onWheel={e => {
          e.preventDefault();
          const delta = Math.max(-0.08, Math.min(0.08, -e.deltaY * 0.0008));
          setZoom(prev => Math.max(0.9, Math.min(1.24, prev + delta)));
        }}
        onPointerDown={e => {
          if (e.button !== 0 || pointersRef.current.size >= 2) return;
          stopAnimation();
          setAutoSpin(false);
          if (pointersRef.current.size === 0) {
            movedRef.current = false;
            velocityRef.current = { vx: 0, vy: 0, at: e.timeStamp };
          }
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp });
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          const prev = pointersRef.current.get(e.pointerId);
          if (!prev) return;
          const next: PointerTrack = { x: e.clientX, y: e.clientY, at: e.timeStamp };
          const other = [...pointersRef.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;

          if (!other && !movedRef.current && Math.hypot(dx, dy) < 4) return;
          pointersRef.current.set(e.pointerId, next);
          if (!movedRef.current) {
            movedRef.current = true;
            setDragging(true);
          }

          if (other) {
            const prevDist = Math.hypot(prev.x - other.x, prev.y - other.y);
            const nextDist = Math.hypot(next.x - other.x, next.y - other.y);
            if (prevDist > 8 && nextDist > 8) {
              setZoom(z => Math.max(0.9, Math.min(1.24, z * (nextDist / prevDist))));
            }
          } else {
            const dt = Math.max(8, next.at - prev.at) / 1000;
            const dAz = dx * 0.68;
            const dPitch = -dy * 0.16;
            velocityRef.current = { vx: dAz / dt, vy: dPitch / dt, at: next.at };
            setAzimuth(a => a + dAz);
            setPitch(p => Math.max(-12, Math.min(14, p + dPitch)));
          }
        }}
        onPointerUp={e => {
          const prev = pointersRef.current.get(e.pointerId);
          if (!prev) return;
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size === 0) {
            setDragging(false);
          }
          if (movedRef.current) {
            if (pointersRef.current.size === 0 && e.timeStamp - velocityRef.current.at < 85) {
              startInertia();
            }
            lastTapRef.current = null;
          } else {
            const tap = { x: e.clientX, y: e.clientY, at: e.timeStamp };
            const lastTap = lastTapRef.current;
            if (lastTap && tap.at - lastTap.at < 300 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 24) {
              lastTapRef.current = null;
              animateToPose(0, 0, 1);
            } else {
              lastTapRef.current = tap;
            }
          }
        }}
        onPointerCancel={e => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size === 0) setDragging(false);
        }}
        onLostPointerCapture={e => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size === 0) setDragging(false);
        }}
        onKeyDown={e => {
          switch (e.key) {
            case 'ArrowLeft':
              setAutoSpin(false);
              setAzimuth(a => a - 18);
              break;
            case 'ArrowRight':
              setAutoSpin(false);
              setAzimuth(a => a + 18);
              break;
            case 'ArrowUp':
              setPitch(p => Math.min(14, p + 3));
              break;
            case 'ArrowDown':
              setPitch(p => Math.max(-12, p - 3));
              break;
            case 'Home':
              animateToPose(0, 0, 1);
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      />

      <div
        className="home-3d-gimbal"
        style={{
          transform: landscape
            ? `scale(${Math.round(pose.clampedZoom * baseScale * 1000) / 1000})`
            : `perspective(1020px) translateY(${Math.round((pose.liftY + baseOffsetY) * 100) / 100}px) rotateX(${pose.tiltX}deg) rotateY(${pose.tiltY}deg) scale(${Math.round(pose.clampedZoom * baseScale * 1000) / 1000}) scaleX(${pose.flipX * pose.foreshortenX})`,
        }}
      >
        <img
          className="static3d contain"
          data-landscape={landscape || undefined}
          src={image}
          alt="车辆 3D 互动外观"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={onImageError}
        />
        {!landscape && <div className="home-3d-clearcoat" aria-hidden="true" />}
      </div>

      <HomeCarHotspots
        azimuth={azimuth}
        pitch={pitch}
        zoom={zoom}
        landscape={landscape}
        interacting={dragging}
      />

      <div className="home-stage-hud" data-no-tab-swipe role="toolbar" aria-label="3D 展车台控制">
        <button
          type="button"
          className="home-stage-chip"
          data-active={autoSpin || undefined}
          aria-pressed={autoSpin}
          onClick={() => {
            stopAnimation();
            setAutoSpin(s => !s);
          }}
        >
          <Icon name="whirl" size={13} />
          <span>360°</span>
        </button>
        <button
          type="button"
          className="home-stage-chip"
          data-active={isRotated || undefined}
          onClick={cycleAngleOrReset}
          aria-label={isRotated ? '复位车模视角' : '切换展车视角'}
        >
          <span>{isRotated ? `${pose.normalizedAzimuth}° 复位` : '多视角'}</span>
        </button>
        <button
          type="button"
          className="home-stage-chip"
          data-active={showHotspots || undefined}
          aria-pressed={showHotspots}
          onClick={() => setShowHotspots(!showHotspots)}
        >
          <Icon name="locate" size={13} />
          <span>触控点</span>
        </button>
      </div>
    </div>
  );
}

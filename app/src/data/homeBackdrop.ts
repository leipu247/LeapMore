import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteDataset, readDataset, readSetting, saveDataset, saveSetting } from './localDatabase.ts';
import type { ResolvedCockpitTheme } from '../ui/cockpitTheme.ts';

export type HomeBackdropId =
  | 'auto'
  | 'winter'
  | 'aurora'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'studio'
  | 'custom';

export type CustomBackdropBlend = 'mist' | 'vivid' | 'obsidian';

export interface CustomHomeBackdropAsset {
  dataUrl: string;
  name: string;
  updatedAt: number;
}

export interface HomeBackdropPreset {
  id: Exclude<HomeBackdropId, 'custom'>;
  label: string;
  subtitle: string;
  thumb?: string;
  scenery?: string;
  darkHero: boolean;
  haze?: string;
  ground?: string;
  sky?: string;
}

const CUSTOM_BACKDROP_DATASET_KEY = 'home-custom-backdrop:v1';

export const HOME_BACKDROP_PRESETS: readonly HomeBackdropPreset[] = [
  {
    id: 'auto',
    label: '智能昼夜',
    subtitle: '日间雪山 · 夜间极光',
    darkHero: false,
  },
  {
    id: 'winter',
    label: '雪山冰湖',
    subtitle: '澄澈高山雪松',
    thumb: '/viewer/thumb-winter.webp',
    scenery: "url('/viewer/hd-winter.webp')",
    darkHero: false,
    haze: 'linear-gradient(#c2e0f8 0%, #d9edfbcb 28%, #ecf6ff44 54%, #deecf9bb 64%, #c8daea 70%, #e1edf6 86%, #dbeaf5)',
    ground: '#dbeaf5',
  },
  {
    id: 'aurora',
    label: '北境极光',
    subtitle: '深邃星空极光',
    thumb: '/viewer/thumb-aurora.webp',
    scenery: "url('/viewer/hd-aurora.webp')",
    darkHero: true,
    haze: 'linear-gradient(#0b1c33 0%, #0c213ae6 24%, #1035524a 53%, #213e57a6 62%, #426482 70%, #2f506d 84%, #223c54)',
    ground: '#223c54',
  },
  {
    id: 'spring',
    label: '春日花海',
    subtitle: '樱花晴空草甸',
    thumb: '/viewer/thumb-spring.webp',
    scenery: "url('/viewer/hd-spring.webp')",
    darkHero: false,
    haze: 'linear-gradient(#b8d8f7 0%, #d3e8fcc4 26%, #eef7ff38 52%, #e6ecf6ba 63%, #d5dfe9 71%, #e5ecf4 86%, #dfe9f3)',
    ground: '#dfe9f3',
  },
  {
    id: 'summer',
    label: '盛夏晴滩',
    subtitle: '碧海蓝天海岸',
    thumb: '/viewer/thumb-summer.webp',
    scenery: "url('/viewer/hd-summer.webp')",
    darkHero: false,
    haze: 'linear-gradient(#9ecdf6 0%, #c1e2f9c2 26%, #e7f6ff36 52%, #e6ecefbb 63%, #d8e4ec 71%, #e4eef5 86%, #dceaf3)',
    ground: '#dceaf3',
  },
  {
    id: 'autumn',
    label: '金秋山林',
    subtitle: '暖阳落日秋林',
    thumb: '/viewer/thumb-autumn.webp',
    scenery: "url('/viewer/hd-autumn.webp')",
    darkHero: false,
    haze: 'linear-gradient(#f2cbb0 0%, #f5dac3c4 26%, #fdf0e338 52%, #eadbcfbf 63%, #dfd2c8 71%, #eae3dc 86%, #e5dfd9)',
    ground: '#e5dfd9',
  },
  {
    id: 'studio',
    label: '极简影棚',
    subtitle: '纯净建筑光影',
    thumb: '/viewer/thumb-studio.webp',
    scenery: "url('/viewer/hd-studio.webp')",
    darkHero: false,
    haze: 'linear-gradient(#dfe5ec 0%, #e7ecf1c8 26%, #f5f8fb38 52%, #dfe6edbf 63%, #cfd8e2 71%, #e2e9f0 86%, #dde6ef)',
    ground: '#dde6ef',
  },
] as const;

export function resolveBackdropVariables(options: {
  backdropId: HomeBackdropId;
  cockpitTheme: ResolvedCockpitTheme;
  customDataUrl?: string | null;
  customBlend?: CustomBackdropBlend;
}): {
  activeId: HomeBackdropId;
  darkHero: boolean;
  isCustomPhoto: boolean;
  cssVars: Record<string, string>;
} {
  const isNightTheme = options.cockpitTheme === 'night-obsidian';
  const blend = options.customBlend ?? 'mist';

  if (options.backdropId === 'custom' && options.customDataUrl) {
    const safeUrl = options.customDataUrl.replace(/["\\\n\r]/g, '');
    const forceDark = blend === 'obsidian' || (isNightTheme && blend !== 'vivid');
    const ground = forceDark ? '#1a2f45' : isNightTheme ? '#1f364e' : '#dbeaf5';
    const haze =
      blend === 'obsidian'
        ? `linear-gradient(rgba(9, 22, 38, 0.72) 0%, rgba(12, 28, 48, 0.45) 32%, rgba(16, 36, 58, 0.24) 56%, rgba(22, 44, 68, 0.78) 74%, ${ground} 96%)`
        : blend === 'vivid'
          ? isNightTheme
            ? `linear-gradient(rgba(10, 24, 42, 0.42) 0%, rgba(12, 28, 48, 0.14) 36%, rgba(18, 38, 58, 0.12) 58%, rgba(25, 48, 72, 0.76) 78%, ${ground} 98%)`
            : `linear-gradient(rgba(214, 234, 249, 0.46) 0%, rgba(232, 244, 253, 0.14) 36%, rgba(238, 247, 255, 0.1) 58%, rgba(214, 230, 243, 0.76) 78%, ${ground} 98%)`
          : isNightTheme
            ? `linear-gradient(rgba(11, 27, 48, 0.62) 0%, rgba(14, 33, 56, 0.34) 30%, rgba(18, 42, 68, 0.18) 54%, rgba(26, 52, 78, 0.82) 74%, ${ground} 96%)`
            : `linear-gradient(rgba(202, 228, 248, 0.68) 0%, rgba(224, 240, 252, 0.38) 30%, rgba(238, 247, 255, 0.18) 54%, rgba(211, 228, 242, 0.82) 74%, ${ground} 96%)`;

    return {
      activeId: 'custom',
      darkHero: forceDark || isNightTheme,
      isCustomPhoto: true,
      cssVars: {
        '--scenery': `url("${safeUrl}")`,
        '--haze': haze,
        '--ground': ground,
      },
    };
  }

  const effectiveId: Exclude<HomeBackdropId, 'custom'> =
    options.backdropId === 'custom'
      ? 'auto'
      : options.backdropId;

  if (effectiveId === 'auto') {
    return {
      activeId: 'auto',
      darkHero: isNightTheme,
      isCustomPhoto: false,
      cssVars: {},
    };
  }

  const preset = HOME_BACKDROP_PRESETS.find(item => item.id === effectiveId) ?? HOME_BACKDROP_PRESETS[0]!;
  if (preset.id === 'auto') {
    return {
      activeId: 'auto',
      darkHero: isNightTheme,
      isCustomPhoto: false,
      cssVars: {},
    };
  }

  // In Night Obsidian theme, keep bottom ground blending smoothly into dark glass cards if user chose a daytime panorama
  const nightAdaptedHaze =
    isNightTheme && !preset.darkHero
      ? 'linear-gradient(rgba(16, 36, 58, 0.38) 0%, rgba(20, 44, 68, 0.18) 32%, rgba(18, 38, 58, 0.16) 54%, rgba(26, 50, 74, 0.78) 72%, #223c54 96%)'
      : preset.haze;
  const nightAdaptedGround = isNightTheme && !preset.darkHero ? '#223c54' : preset.ground;

  const cssVars: Record<string, string> = {};
  if (preset.scenery) cssVars['--scenery'] = preset.scenery;
  if (nightAdaptedHaze) cssVars['--haze'] = nightAdaptedHaze;
  if (nightAdaptedGround) cssVars['--ground'] = nightAdaptedGround;

  return {
    activeId: preset.id,
    darkHero: preset.darkHero || isNightTheme,
    isCustomPhoto: false,
    cssVars,
  };
}

export async function readCustomHomeBackdrop(): Promise<CustomHomeBackdropAsset | null> {
  return (await readDataset<CustomHomeBackdropAsset>(CUSTOM_BACKDROP_DATASET_KEY)) ?? null;
}

export async function saveCustomHomeBackdrop(asset: CustomHomeBackdropAsset): Promise<void> {
  await saveDataset(CUSTOM_BACKDROP_DATASET_KEY, asset);
}

export async function clearCustomHomeBackdrop(): Promise<void> {
  await deleteDataset(CUSTOM_BACKDROP_DATASET_KEY);
}

const BACKDROP_SYNC_EVENT = 'leap-home-backdrop-sync';

function useSyncedLocalPref<T>(key: string, fallback: T): [T, (next: T) => void] {
  const [state, setState] = useState<T>(() => readSetting<T>(key, fallback));
  useEffect(() => {
    const sync = () => setState(readSetting<T>(key, fallback));
    window.addEventListener(BACKDROP_SYNC_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BACKDROP_SYNC_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [key, fallback]);
  const update = useCallback(
    (next: T) => {
      saveSetting(key, next);
      setState(next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(BACKDROP_SYNC_EVENT));
      }
    },
    [key],
  );
  return [state, update];
}

export function useHomeStageHotspots(): [boolean, (next: boolean) => void] {
  return useSyncedLocalPref<boolean>('homeCarHotspotsOn', true);
}

export function useHomeBackdrop(cockpitTheme: ResolvedCockpitTheme) {
  const qc = useQueryClient();
  const [backdropId, setBackdropId] = useSyncedLocalPref<HomeBackdropId>('homeBackdropId', 'auto');
  const [customBlend, setCustomBlend] = useSyncedLocalPref<CustomBackdropBlend>('homeBackdropBlend', 'mist');
  const [showHotspots, setShowHotspots] = useHomeStageHotspots();

  const customQuery = useQuery({
    queryKey: ['home-custom-backdrop'],
    staleTime: Infinity,
    queryFn: readCustomHomeBackdrop,
  });

  const resolved = useMemo(
    () =>
      resolveBackdropVariables({
        backdropId,
        cockpitTheme,
        customDataUrl: customQuery.data?.dataUrl ?? null,
        customBlend,
      }),
    [backdropId, cockpitTheme, customQuery.data?.dataUrl, customBlend],
  );

  const uploadCustomBackdrop = useCallback(
    async (asset: CustomHomeBackdropAsset) => {
      await saveCustomHomeBackdrop(asset);
      qc.setQueryData(['home-custom-backdrop'], asset);
      setBackdropId('custom');
    },
    [qc, setBackdropId],
  );

  const removeCustomBackdrop = useCallback(async () => {
    await clearCustomHomeBackdrop();
    qc.setQueryData(['home-custom-backdrop'], null);
    if (backdropId === 'custom') setBackdropId('auto');
  }, [backdropId, qc, setBackdropId]);

  return {
    backdropId,
    setBackdropId,
    customBlend,
    setCustomBlend,
    customAsset: customQuery.data ?? null,
    uploadCustomBackdrop,
    removeCustomBackdrop,
    showHotspots,
    setShowHotspots,
    resolved,
  };
}

export interface TurntablePose {
  /** Normalized 0..360 azimuth degrees */
  normalizedAzimuth: number;
  /** CSS perspective rotateY in degrees (-26..+26), never paper-thin */
  tiltY: number;
  /** CSS perspective rotateX in degrees (-12..+14) */
  tiltX: number;
  /** +1 for left-front hemisphere, -1 for right-front hemisphere */
  flipX: 1 | -1;
  /** Bounded horizontal foreshortening (0.84..1.04) to convey 3D turn depth without distortion */
  foreshortenX: number;
  /** Vertical slight breathing lift during rotation */
  liftY: number;
  /** Specular clearcoat highlight sweep (-65%..+65%) */
  sheenOffsetPct: number;
  /** Panoramic skybox horizontal pan offset (-24%..+24%) */
  parallaxX: number;
  /** Panoramic skybox vertical pan offset (-4%..+4%) */
  parallaxY: number;
  /** Directional ground contact shadow horizontal shift (-16px..+16px) */
  shadowShiftPx: number;
  /** Zoom factor clamped to 0.9..1.25 */
  clampedZoom: number;
  /** Human-readable camera angle label */
  angleLabel: string;
}

export function normalizeOrbitDegrees(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Computes a continuous 360° 3D spatial showroom pose for official factory studio renders
 * so dragging or 360° auto-cruising smoothly orbits across left-front, front-angled,
 * right-front, and side-profile views with bounded foreshortening, skybox parallax,
 * rotating 3D ground ring, and dynamic clearcoat reflections.
 */
export function computeTurntablePose(
  azimuthDeg: number,
  pitchDeg = 0,
  zoom = 1,
): TurntablePose {
  const normalizedAzimuth = normalizeOrbitDegrees(azimuthDeg);
  const rad = (normalizedAzimuth * Math.PI) / 180;
  const sinA = Math.sin(rad);
  const cosA = Math.cos(rad);

  // Left-front hemisphere: [0..90) U (270..360); Right-front hemisphere: [90..270]
  const flipX: 1 | -1 = cosA >= 0 ? 1 : -1;

  // Smooth 3D perspective yaw (-24°..+24°) & bounded foreshortening (0.86..1.02)
  const tiltY = Math.round(sinA * 23 * 100) / 100;
  const clampedPitch = Math.max(-12, Math.min(14, Number.isFinite(pitchDeg) ? pitchDeg : 0));
  const tiltX = Math.round(-clampedPitch * 0.72 * 100) / 100;
  const foreshortenX = Math.round((0.86 + 0.14 * Math.abs(cosA)) * 1000) / 1000;
  const liftY = Math.round((clampedPitch * 0.45 - (1 - Math.abs(cosA)) * 2.5) * 100) / 100;

  const sheenOffsetPct = Math.round(sinA * 62 * 10) / 10;
  const parallaxX = Math.round(-sinA * 22 * 100) / 100;
  const parallaxY = Math.round(clampedPitch * 0.25 * 100) / 100;
  const shadowShiftPx = Math.round(-sinA * 14 * 10) / 10;
  const clampedZoom = Math.max(0.9, Math.min(1.24, Number.isFinite(zoom) ? zoom : 1));

  let angleLabel = '左前 45°';
  if (normalizedAzimuth >= 35 && normalizedAzimuth < 88) angleLabel = '正前微倾';
  else if (normalizedAzimuth >= 88 && normalizedAzimuth < 145) angleLabel = '右前 45°';
  else if (normalizedAzimuth >= 145 && normalizedAzimuth < 215) angleLabel = '右侧环视';
  else if (normalizedAzimuth >= 215 && normalizedAzimuth < 272) angleLabel = '右后侧视';
  else if (normalizedAzimuth >= 272 && normalizedAzimuth < 325) angleLabel = '左侧环视';

  return {
    normalizedAzimuth: Math.round(normalizedAzimuth),
    tiltY,
    tiltX,
    flipX,
    foreshortenX,
    liftY,
    sheenOffsetPct,
    parallaxX,
    parallaxY,
    shadowShiftPx,
    clampedZoom: Math.round(clampedZoom * 1000) / 1000,
    angleLabel,
  };
}

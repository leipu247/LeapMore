import { memo, useEffect, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { Capacitor } from '@capacitor/core';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useHomeBackdrop } from '../../data/homeBackdrop';
import { useModelContext, useVehicleRefreshing } from '../context';
import { ControlNotice } from './commands';
import { VehicleShortcuts, useVehicleControls } from './controls';
import { HomeFleet } from './HomeFleet';
import { HomeSmartDeck } from './HomeSmartDeck';
import { VehicleControl } from './VehicleControl';
import { clock, stamp, value } from '../../ui/components';
import { ChildPageLink } from '../../ui/pageNavigation';
import { GlassRim } from '../../ui/WebGlassRefraction';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { mapPoint, positionAge } from './Location';
import { ParkingPhoto } from './ParkingPhoto';
import { VehicleMap, homeMapAnchor } from './AmapView';
import { amapVehicleScope, useAmapAddress } from './amapServices';
import { useChargingConfig, usePreheatSchedules } from './chargeSchedules';
import { SentryIndicator } from './Sentry';

import { HomeClimate } from './HomeClimate';
import { Tires } from './Tires';

function Battery({ percent, charging }: { percent: number | null; charging: boolean }) {
  return <span aria-hidden="true" className="home-battery" data-charging={charging || undefined}>
    <i style={{ width: Math.min(100, Math.max(0, percent ?? 0)) + '%' }} />
    {charging && <Icon name="bolt" size={12} />}
  </span>;
}

function Entry({ icon, title, to, action, alert, scheduled }: { icon: IconName; title: string; to?: string; action?: () => void; alert?: boolean; scheduled?: boolean }) {
  const body = <><span className="entry-ic"><Icon name={icon} size={24} /></span><span className="entry-title">{title}</span></>;
  return to ? <Link className="entry" to={to} data-scheduled={scheduled || undefined} aria-description={scheduled ? '已开启充电或电池预热预约' : undefined}>{body}</Link> :
    <button type="button" className="entry" data-pressure-alert={alert || undefined}
      aria-label={icon === 'tirePressure' ? title === '胎压' ? '胎压，暂未上报' : '最低胎压 ' + title : undefined}
      aria-description={alert ? '胎压异常' : undefined} onClick={action}>{body}</button>;
}

const RangeSummary = memo(function RangeSummary({ range, soc, reev, fuel, electricRange, fuelRange, charging, chargeLabel }: {
  range: number | null; soc: number | null; reev: boolean; fuel: number | null; electricRange: number | null;
  fuelRange: number | null; charging: boolean; chargeLabel: string;
}) {
  return <Link className="home-range" to="/charging">
    <div className="energy-val">{value(range)}<i>km</i></div>
    <div className="soc-line">
      <Battery percent={soc} charging={charging} />
      <span>{value(soc)}{soc !== null && '%'}</span>
      {reev && <><Icon name="fuel" size={16} /><span>{value(fuel)}{fuel !== null && '%'}</span></>}
      <span className="hero-charge">{chargeLabel}</span>
    </div>
    {reev && <div className="split-range">电 {value(electricRange)} km · 油 {value(fuelRange)} km</div>}
  </Link>;
});

function ThemeToggleButton() {
  const { cockpitTheme, setCockpitThemeMode } = useModelContext();
  const isNight = cockpitTheme === 'night-obsidian';
  return (
    <button
      type="button"
      className="hero-icon-btn hero-theme-toggle"
      aria-label={isNight ? '切换至日间模式' : '切换至夜间模式'}
      title={isNight ? '切换至日间模式' : '切换至夜间模式'}
      onClick={() => setCockpitThemeMode(isNight ? 'day-warm' : 'night-obsidian')}
    >
      {isNight ? (
        <Icon name="sun" size={20} />
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={19}
          height={19}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20.4 14.8A8.5 8.5 0 0 1 9.2 3.6a8.5 8.5 0 1 0 11.2 11.2Z" />
        </svg>
      )}
    </button>
  );
}

function RefreshVehicle() {
  const { refresh } = useModelContext();
  const refreshing = useVehicleRefreshing();
  return <button type="button" className="hero-icon-btn hero-refresh" aria-label="刷新" aria-busy={refreshing} disabled={refreshing}
    onClick={() => void refresh(true)}><Icon name="refresh" size={20} /></button>;
}

const HomeMap = memo(function HomeMap({ active, lat, lon, illustrated }: { active: boolean; lat: number; lon: number; illustrated: boolean }) {
  const { pathname } = useLocation();
  const keep = pathname === '/location' || active || Capacitor.getPlatform() === 'android' && ['/home', '/records', '/energy', '/mine'].includes(pathname);
  const [retained, setRetained] = useState(false);
  useEffect(() => {
    if (active || !keep) setRetained(active && keep);
  }, [active, keep]);
  if (!active && !(keep && retained)) return null;
  return <div className="home-mini-map"><VehicleMap active={active} lat={lat} lon={lon} height="100%" preview illustrated={illustrated} /></div>;
});

export function Home({ active, modelSlot }: { active: boolean; modelSlot: RefObject<HTMLDivElement> }) {
  const model = useModelContext();
  const c = useVehicleControls();
  const chargePlan = useChargingConfig(active);
  const { schedules: preheat } = usePreheatSchedules(active);
  const scheduled = model.canSee('control') && ((model.simulated ? c.settings.schedule : chargePlan.data?.enabled) || preheat.data?.some(plan => plan.enabled));
  const v = model.current;
  const [params, updateParams] = useSearchParams();
  function controls(open: boolean) {
    const next = new URLSearchParams(params);
    if (open) next.set('panel', 'control');
    else next.delete('panel');
    updateParams(next, { replace: true });
  }
  const [tires, showTires] = useState(false);
  const validTires = v.tires.slice(0, 4).filter((n): n is number => n !== null && Number.isFinite(n) && n >= 0);
  const lowestTire = validTires.length ? Math.min(...validTires) : null;
  const [picture, showPicture] = useState(false);
  const backdrop = useHomeBackdrop(model.cockpitTheme);

  useEffect(() => {
    const onOpenTires = () => showTires(true);
    window.addEventListener('leap-open-tires', onOpenTires);
    return () => window.removeEventListener('leap-open-tires', onOpenTires);
  }, []);

  useEffect(() => {
    if (!active) { showTires(false); showPicture(false); }
  }, [active]);
  const point = v.location && v.location.coordinate !== 'unknown' ? mapPoint(v.location) : null;
  const { data: locationAddress } = useAmapAddress(model.canResolveVehicleAddress ? point : null,
    active && model.canSee('location') && !model.simulated, amapVehicleScope(model.profileScope, model.vehicle));
  const shortAddress = locationAddress && locationAddress.length > 8 ? '…' + locationAddress.slice(-8) : locationAddress;
  const mapTitle = model.simulated && point ? '世纪公园' : shortAddress || '车辆位置';
  const reev = v.powertrain === 'reev';
  const showPreviousState = !model.simulated && (model.scenario === 'offline' || model.scenario === 'stale');
  const updateTime = model.simulated ? model.debug.updated ? clock(model.debug.updated) : '20:35' : stamp(v.at);
  const demoOffline = model.simulated && model.scenario === 'offline';
  const demoStale = model.simulated && model.scenario === 'stale';
  const stateLabel = demoOffline ? '车辆离线' : demoStale ? '数据可能过期' : v.driving == null ? '状态未知' : v.driving ? '行驶中' : '已驻车';
  const updateLabel = demoOffline ? '缓存车况' : demoStale ? '38 分钟前' :
    showPreviousState ? (v.at ? '上次车况 · ' + updateTime : '暂无车况') : updateTime + ' 更新';
  const recoveryLabel = '正在重新读取车况' + (v.at ? ' · 上次更新 ' + updateTime : '');
  const homeStyle = Object.keys(backdrop.resolved.cssVars).length
    ? (backdrop.resolved.cssVars as CSSProperties)
    : undefined;

  return <div className="home" style={homeStyle}>
    <div
      className="hero"
      data-reev={reev || undefined}
      data-dark-hero={backdrop.resolved.darkHero || undefined}
      data-custom-backdrop={backdrop.resolved.isCustomPhoto || undefined}
    >
      <header className="hero-top"><div className="hero-title">
        <HomeFleet key={model.profileScope + ':' + model.vehicleId} active={active} />
        <div className="sub" role="status">
          <span className="hero-state" data-warn={showPreviousState || model.scenario === 'stale' || model.scenario === 'offline' || undefined}>
            <i aria-hidden="true" />{stateLabel}</span>
          <span>{model.stateRecovering ? recoveryLabel : updateLabel}</span>
        </div></div>
        <div className="hero-tools">
          <ChildPageLink
            className="hero-spec-pill"
            to="/appearance"
            aria-label="车辆外观"
            title="车辆外观"
          >
            <i style={{ backgroundColor: model.paint.hex }} aria-hidden="true" />
            <span>外观</span>
          </ChildPageLink>
          <ThemeToggleButton />
          <RefreshVehicle />
        </div>
      </header>
      <div className="hero-metrics">
        <RangeSummary range={v.range} soc={v.soc} reev={reev} fuel={v.fuel} electricRange={v.electricRange}
          fuelRange={v.fuelRange} charging={v.charging === 'charging'} chargeLabel={c.chargeLabel} />
        <div className="hero-lock">
          {c.sentryActive && <div className="hero-sentry"><SentryIndicator /></div>}
          <button type="button" className="lock-state" disabled={!model.cabin.action(110) || !!c.reason('lock')} onClick={c.lock}>
          <Icon name={c.locked === false ? 'doorUnlock' : 'doorLock'} size={17} />
          <span className={c.locked === false ? 'lock-open-status' : undefined}>{c.locked === null ? '锁状态未知' : c.locked ? '车门已锁' : '车门未锁'}</span></button>
          {model.scenario === 'pending' && <div className="pending-lock"><span className="pill pending">待车端确认</span></div>}</div>
      </div>
      <div className="home-model-slot" ref={modelSlot} aria-hidden="true" />
      <VehicleShortcuts visible={active} />
    </div>
    <div className="home-cards">
      {!(model.stateRecovering && model.scenario === 'offline') && <ControlNotice />}
      <div className="grid2">
        <HomeClimate active={active} />
        {model.canSee('location') ? <div className="card map-card">
          <Link to="/location" className="home-map-link" aria-label="查看车辆位置">
            {point ? <HomeMap active={active} lat={point.lat} lon={point.lon}
              illustrated={model.simulated} /> : active && <div className="map-bg" />}
            <span className="map-top tile-title" title={locationAddress}><span className="map-title">{mapTitle}</span><Icon name="chevron" size={13} /></span>
            <span className="map-time">{v.location ? positionAge(model, v.location.at) : '暂无定位'}</span>
            {point && <span className="map-pin" aria-hidden="true" style={{ left: 100 * homeMapAnchor.x + '%', top: 100 * homeMapAnchor.y + '%' }}><Icon name="carFill" size={19} /></span>}
          </Link>
          <div className="map-pills tile-actions"><button type="button" className="map-pill" aria-label="驻车照片" onClick={() => showPicture(true)}><span><Icon name="camera" size={18} />照片</span></button>
            {model.cabin.action(120) && <button type="button" className="map-pill" aria-label="鸣笛寻车" disabled={!!c.reason('find')} onClick={c.find}><span><Icon name="carHorn" size={18} />寻车</span></button>}
          </div></div> :
          <div className="card grant-card"><div className="confirm-ic"><Icon name="locate" /></div><b>车辆定位未授权</b>
            <ChildPageLink className="link" to="/vehicle-access">查看车辆授权</ChildPageLink>{model.cabin.action(120) && <button type="button" className="map-pill" disabled={!!c.reason('find')} onClick={c.find}>鸣笛寻车</button>}</div>}
      </div>
      <div className="card home-entries" role="group" aria-label="车辆工具">
        <GlassRim />
        <Entry icon="plug" title="充电" to="/charging" scheduled={!!scheduled} />
        <Entry icon="tirePressure" title={lowestTire === null ? '胎压' : value(lowestTire) + ' kPa'} alert={model.tireAlerts.some(Boolean)} action={() => showTires(true)} />
        <Entry icon="climatePresets" title="控制" action={() => controls(true)} />
      </div>
      <HomeSmartDeck onOpenTires={() => showTires(true)} />
      {model.mode === 'ha' && <div className="home-caption"><Link className="link" to="/login">登录零跑查看实时车况</Link></div>}
    </div>
    {active && params.get('panel') === 'control' && <VehicleControl close={() => controls(false)} />}
    {active && tires && <Tires close={() => showTires(false)} />}{active && picture && <ParkingPhoto key={model.profileScope + ':' + model.vehicleId} close={() => showPicture(false)} />}
  </div>;
}

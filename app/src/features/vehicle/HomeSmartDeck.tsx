import { useEffect, useMemo, useState } from 'react';
import { allowsPreparationContent, preparationContent, type PreparationPreset } from '../../data/cloud/preparation';
import { readSetting, saveSetting } from '../../data/localDatabase';
import { GlassRim } from '../../ui/WebGlassRefraction';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { Sheet, value } from '../../ui/components';
import { useModelContext } from '../context';
import { BluetoothKeyCard } from './BluetoothKeyCard';
import { PresetEditor, initialPresets, loadPreparationPresets, presetSummary } from './PreparationPresets';
import { PreparationSchedules } from './PreparationSchedules';
import { useVehicleControls } from './controls';
import { useVehicleBluetooth } from './vehicleBluetooth';

const TIRE_LABELS = ['左前', '右前', '左后', '右后'] as const;

export function HomeSmartDeck({
  onOpenTires,
}: {
  onOpenTires: () => void;
}) {
  const m = useModelContext();
  const c = useVehicleControls();
  const bluetooth = useVehicleBluetooth();
  const scope = m.profileScope + ':' + m.vehicleId;
  const storageKey = 'preparation-presets:' + scope;

  const [savedPresets, setSavedPresets] = useState(() =>
    loadPreparationPresets(readSetting(storageKey, null), m.vehicle),
  );
  useEffect(() => {
    setSavedPresets(loadPreparationPresets(readSetting(storageKey, null), m.vehicle));
  }, [storageKey, m.vehicle]);

  const persistPresets = (next: ReturnType<typeof loadPreparationPresets>) => {
    setSavedPresets(next);
    saveSetting(storageKey, next);
    window.dispatchEvent(new Event('quick-controls-changed'));
  };

  const [showSchedules, setShowSchedules] = useState(false);
  const [editingPreset, setEditingPreset] = useState<PreparationPreset>();
  const [showBleKey, setShowBleKey] = useState(false);

  const quickScenes = useMemo(() => {
    const items: {
      id: string;
      title: string;
      sub: string;
      icon: IconName;
      tone: 'warm' | 'cool' | 'brand' | 'amber';
      active?: boolean;
      disabled?: boolean;
      run: () => void;
    }[] = [];

    const coolPreset = c.availablePresets.find(p => p[2].mode === 'cool');
    items.push({
      id: 'rapid-cool',
      title: '极速降温',
      sub: '18℃ 强冷 · 座舱焕新',
      icon: 'snow',
      tone: 'cool',
      active: Boolean(c.climateOn && c.climate.temp <= 19),
      disabled: !m.cabin.action(170) || !!c.reason('climate'),
      run: () => {
        if (coolPreset) {
          c.preset(coolPreset);
        } else {
          c.ask(c.climateCommand({ temp: 18, mode: 'cool', fan: 5 }, '18℃ 强冷降温'));
        }
      },
    });

    const warmPreset = c.availablePresets.find(p => p[2].mode === 'heat');
    items.push({
      id: 'winter-warm',
      title: '温暖座舱',
      sub: '26℃ 制热 · 暖意出行',
      icon: 'flame',
      tone: 'warm',
      active: Boolean(c.climateOn && c.climate.temp >= 25),
      disabled: !m.cabin.action(170) || !!c.reason('climate'),
      run: () => {
        const winterSaved = savedPresets.presets.find(p => p.id === 'winter' || /冬|暖/.test(p.name));
        if (winterSaved && m.vehicle) {
          try {
            const content = preparationContent(winterSaved, m.vehicle);
            if (allowsPreparationContent(m.vehicle, content, false, m.canSee('location'), m.cabinReport)) {
              void c.ask({
                kind: 'prepare',
                title: '立即备车',
                icon: 'flame',
                description: `${winterSaved.name} · ${presetSummary(winterSaved, m.vehicle)}`,
                remote: { kind: 'prepare', content },
                apply: () => c.applyPreparation(winterSaved),
              });
              return;
            }
          } catch {
            // Fall back to direct HVAC heat command
          }
        }
        if (warmPreset) {
          c.preset(warmPreset);
        } else {
          c.ask(c.climateCommand({ temp: 26, mode: 'heat', fan: 3 }, '26℃ 温暖座舱'));
        }
      },
    });

    items.push({
      id: 'fresh-vent',
      title: c.windowOpen ? '关闭透气' : '微风透气',
      sub: c.windowOpen ? '四窗微开透气中' : '四窗微开 · 换气通风',
      icon: 'wind',
      tone: 'brand',
      active: c.windowOpen,
      disabled: !c.canToggleWindow,
      run: () => c.setWindow(c.windowOpen ? 'closed' : 'vent'),
    });

    const defrostPreset = c.availablePresets.find(p => p[2].mode === 'def');
    items.push({
      id: 'defrost',
      title: '除霜除雾',
      sub: '前挡强除霜 · 视野清晰',
      icon: 'defrost',
      tone: 'amber',
      active: Boolean(c.climateOn && c.climate.mode === 'def'),
      disabled: !m.cabin.action(170) || !!c.reason('climate'),
      run: () => {
        if (defrostPreset) {
          c.preset(defrostPreset);
        } else {
          c.ask(c.climateCommand({ temp: 25, fan: 5 }, '前风挡快速除霜'));
        }
      },
    });

    return items;
  }, [c, m.cabin, m.cabinReport, m.canSee, m.vehicle, savedPresets.presets]);

  const tires = m.current.tires;
  const tireAlerts = m.tireAlerts;
  const hasTireAlert = tireAlerts.some(Boolean);
  const allTiresPresent = tires.some(t => t != null);

  const sentryBlocked = !!c.reason('sentry');
  const sentryActive = Boolean(c.sentry);
  const sentryStatusText = c.keepSentry
    ? '保持哨兵守护'
    : sentryActive
      ? '驻车守护开启中'
      : '驻车守护已关闭';

  return (
    <div className="home-smart-deck" aria-label="智控扩展功能区">
      {m.canSee('control') && (
        <section className="card home-scene-card" aria-label="智控场景备车">
          <GlassRim />
          <header className="home-deck-head">
            <div>
              <strong>场景一键备车</strong>
              <span>联动空调、车窗与座舱舒适预设</span>
            </div>
            <div className="home-deck-head-actions">
              {(m.cabin.action(360) || m.cabin.action(361)) && (
                <>
                  <button
                    type="button"
                    className="home-mini-pill"
                    onClick={() => setShowSchedules(true)}
                  >
                    <Icon name="clock" size={13} />定时
                  </button>
                  <button
                    type="button"
                    className="home-mini-pill"
                    onClick={() =>
                      setEditingPreset(
                        savedPresets.presets[0] ?? {
                          ...initialPresets[0],
                          id: 'custom-home',
                          name: '通勤备车',
                        },
                      )
                    }
                  >
                    <Icon name="edit" size={13} />自定义
                  </button>
                </>
              )}
            </div>
          </header>
          <div className="home-scene-grid" role="group" aria-label="快捷备车场景">
            {quickScenes.map(scene => (
              <button
                key={scene.id}
                type="button"
                className="home-scene-btn"
                data-active={scene.active || undefined}
                data-tone={scene.tone}
                disabled={scene.disabled}
                onClick={scene.run}
              >
                <span className="home-scene-ic">
                  <Icon name={scene.icon} size={18} />
                </span>
                <span className="home-scene-copy">
                  <b>{scene.title}</b>
                  <small>{scene.sub}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="home-status-grid">
        <button
          type="button"
          className="card home-tire-card"
          data-alert={hasTireAlert || undefined}
          onClick={onOpenTires}
          aria-label="查看四轮胎压详情"
        >
          <div className="home-status-top">
            <span className="home-status-title">
              <Icon name="tirePressure" size={16} />四轮胎压
            </span>
            <span className="home-status-badge" data-warn={hasTireAlert || undefined}>
              {hasTireAlert ? '异常预警' : allTiresPresent ? '正常' : '未上报'}
            </span>
          </div>
          <div className="home-tire-matrix" aria-hidden="true">
            {TIRE_LABELS.map((label, idx) => {
              const reading = tires[idx];
              const warn = tireAlerts[idx];
              return (
                <div key={label} className="home-tire-cell" data-warn={warn || undefined}>
                  <small>{label}</small>
                  <b>{reading != null ? value(reading) : '--'}</b>
                </div>
              );
            })}
          </div>
          <span className="home-card-foot">单位 kPa · 点按设置提醒阈值</span>
        </button>

        <div className="card home-security-card" role="group" aria-label="哨兵安防与蓝牙钥匙">
          <div className="home-status-top">
            <span className="home-status-title">
              <Icon name="shield" size={16} />安防与钥匙
            </span>
            <span className="home-status-badge" data-on={sentryActive || undefined}>
              {sentryActive ? '守护中' : '待命'}
            </span>
          </div>
          <button
            type="button"
            className="home-security-pill"
            data-active={sentryActive || undefined}
            disabled={sentryBlocked}
            onClick={() => c.toggleSentry(!sentryActive, false)}
          >
            <Icon name="shield" size={16} />
            <div>
              <b>哨兵模式</b>
              <small>{sentryStatusText}</small>
            </div>
          </button>
          <button
            type="button"
            className="home-security-pill"
            data-active={(!bluetooth.demo && bluetooth.connected) || undefined}
            onClick={() => setShowBleKey(true)}
          >
            <Icon name="bluetooth" size={16} />
            <div>
              <b>蓝牙近场钥匙</b>
              <small>{bluetooth.demo ? '模拟近场感应已就绪' : bluetooth.label}</small>
            </div>
          </button>
        </div>
      </div>

      {showSchedules && (
        <PreparationSchedules
          presets={savedPresets.presets}
          selected={savedPresets.selected}
          close={() => setShowSchedules(false)}
        />
      )}
      {editingPreset && (
        <PresetEditor
          initial={editingPreset}
          save={updated => {
            const exists = savedPresets.presets.some(p => p.id === updated.id);
            persistPresets({
              ...savedPresets,
              presets: exists
                ? savedPresets.presets.map(p => (p.id === updated.id ? updated : p))
                : [...savedPresets.presets, updated],
              selected: updated.id,
            });
            setEditingPreset(undefined);
          }}
          close={() => setEditingPreset(undefined)}
        />
      )}
      {showBleKey && (
        <Sheet title="蓝牙近场钥匙" sub={bluetooth.demo ? '演示近场感应' : bluetooth.label} showClose close={() => setShowBleKey(false)}>
          <BluetoothKeyCard bluetooth={bluetooth} scope={scope} compact />
        </Sheet>
      )}
    </div>
  );
}

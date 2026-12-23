import { useEffect, useLayoutEffect, useMemo, useState, type ComponentProps } from 'react';
import { Icon } from '../../ui/Icon';
import { AmapView, routeGap, type RoutePoint } from '../vehicle/AmapView';

const rates = [1, 10, 30, 60, 120];
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

// Keep the original timing inside each continuous run. Hold briefly before
// jumping a gap, without inventing a route or a speed between its endpoints.
function replayFrames(route: RoutePoint[]) {
  let offset = 0;
  return route.map((point, i) => {
    const previous = route[i - 1];
    const gap = !!previous && routeGap(previous, point);
    if (previous) offset += Math.min(point.at - previous.at, gap ? 1000 : Infinity);
    return { at: point.at, offset, gap };
  });
}

function indexAt(frames: ReturnType<typeof replayFrames>, field: 'at' | 'offset', value: number) {
  let left = 0, right = frames.length;
  while (left + 1 < right) {
    const mid = (left + right) >> 1;
    if (frames[mid][field] <= value) left = mid;
    else right = mid;
  }
  return left;
}

export type ReplayPoint = RoutePoint & { soc?: number | null; temperature?: number | null; distanceKm?: number };

type Props = Omit<ComponentProps<typeof AmapView>, 'route' | 'children'> & {
  route: ReplayPoint[];
  visible: boolean;
  manualSelection: { at: number | null };
  onSample: (at: number) => void;
};

export function TripReplayMap({ visible, manualSelection, onSample, ...props }: Props) {
  const { route, live } = props;
  const frames = useMemo(() => replayFrames(route), [route]);
  const duration = frames.at(-1)!.offset;
  const supported = !live && duration > 0;
  const [rate, setRate] = useState(duration < 60_000 ? 1 : duration < 300_000 ? 10 : 60);
  const [playing, setPlaying] = useState(false);
  const [following, setFollowing] = useState(false);
  const [position, setPosition] = useState<number | null>(null);
  const manualIndex = indexAt(frames, 'at', manualSelection.at ?? 0);
  const offset = Math.min(position ?? frames[manualIndex].offset, duration);
  const index = indexAt(frames, 'offset', offset);
  const current = frames[index], next = frames[index + 1];
  const ratio = !next || next.gap ? 0 : (offset - current.offset) / (next.offset - current.offset);
  const time = current.at + (next ? (next.at - current.at) * ratio : 0);
  const sample = current.at;
  const ended = offset >= duration;
  const replaying = supported && position !== null;
  const tracking = following && visible && replaying && !ended;
  const { speed, soc, temperature, distanceKm } = route[index];
  const timestamp = clock.format(time);
  const speedText = next?.gap ? '采样缺口' : speed == null ? '— km/h' : Math.round(speed) + ' km/h';

  useLayoutEffect(() => {
    setPlaying(false);
    setFollowing(false);
    setPosition(null);
  }, [manualSelection, supported]);
  useEffect(() => {
    if (replaying) onSample(sample);
  }, [sample, replaying, onSample]);
  useEffect(() => {
    if (!visible || ended) { setPlaying(false); setFollowing(false); }
    if (!visible || ended || !playing) return;
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pause);
    let previous = performance.now(), frame: number;
    function tick(now: number) {
      const elapsed = now - previous;
      if (elapsed >= 32) {
        previous = now;
        setPosition(value => Math.min(duration, (value ?? 0) + elapsed * rate));
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', pause);
    };
  }, [playing, visible, ended, rate, duration]);

  const label = playing ? '暂停轨迹' : ended ? '重新播放轨迹' : offset > 0 ? '继续播放轨迹' : '播放轨迹';
  return <>
    <AmapView {...props} tracking={tracking} selectedAt={replaying ? current.at : manualSelection.at}
      replayRatio={replaying ? ratio : undefined}>
      {tracking && <div className="replay-readings" role="group" aria-label="当前轨迹点数据">
        <div><time>{timestamp}</time><strong>{speedText}</strong></div>
        {!next?.gap && (soc != null || temperature != null || distanceKm != null) && <div>
          {soc != null && <span><Icon name="battery" size={14} /><span className="sr-only">电量</span>{Number(soc.toFixed(1))}%</span>}
          {temperature != null && <span><Icon name="thermometer" size={13} /><span className="sr-only">电池最低温</span>{Number(temperature.toFixed(1))}℃</span>}
          {distanceKm != null && <span><Icon name="route" size={13} /><span className="sr-only">距起点</span>{distanceKm.toFixed(2)} km</span>}
        </div>}
      </div>}
    </AmapView>
    {supported && <div className="trip-replay" role="group" aria-label="轨迹回放" data-no-tab-swipe>
      <button type="button" className="replay-toggle" aria-label={label} title={label} onClick={() => {
        if (!playing) {
          setPosition(ended ? 0 : offset);
          setFollowing(true);
        }
        setPlaying(!playing);
      }}>
        <Icon name={playing ? 'pause' : ended ? 'refresh' : 'play'} size={20} />
      </button>
      <div className="replay-progress">
        {!tracking && <div><time>{timestamp}</time><span>{speedText}</span></div>}
        <input aria-label="回放进度" aria-valuetext={timestamp} type="range" min={0} max={duration} step={1}
          value={Math.round(offset)} onPointerDown={() => setPlaying(false)}
          onChange={e => { setPlaying(false); setPosition(e.currentTarget.valueAsNumber); }} />
      </div>
      <button type="button" className="replay-rate" aria-label={'切换回放倍速，当前 ' + rate + ' 倍'}
        onClick={() => setRate(rates[(rates.indexOf(rate) + 1) % rates.length])}>{rate}×</button>
    </div>}
  </>;
}

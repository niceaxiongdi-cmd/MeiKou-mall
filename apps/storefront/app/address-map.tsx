'use client';

import { useEffect, useRef, useState } from 'react';
import { amapServiceError, distanceFrom, loadAMap, locateDevice, type AddressComponent, type LngLat, type MapPoint, type ServiceCallback } from './amap-sdk';

type Selection = MapPoint & { region: string; addressLine: string };
type Props = { initial: MapPoint | null; onChoose: (selection: Selection) => void; onCancel: () => void };
type Match = { id: string; name: string; location: LngLat; region: string; address: string; distance: number | null };

function getCity(component?: AddressComponent) {
  if (typeof component?.city === 'string' && component.city) return component.city;
  const province = component?.province;
  return province && ['北京市', '上海市', '天津市', '重庆市'].includes(province) ? province : '';
}

const cityName = (city: string) => city.replace(/市$/, '');
const formatDistance = (meters: number) => meters < 1000 ? `${Math.round(meters)} 米` : `${(meters / 1000).toFixed(1)} 公里`;
const searchRadii = [1000, 3000, 5000, 10000] as const;
const maxNearbyAccuracy = searchRadii[0] / 2;

export function AddressMap({ initial, onChoose, onCancel }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const search = useRef<(query: string, city: string, radius: number) => void>(null);
  const locate = useRef<(force?: boolean) => void>(null);
  const chooseMatch = useRef<(match: Match) => void>(null);
  const pickingOrigin = useRef(false);
  const cityEdited = useRef(false);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [locating, setLocating] = useState(false);
  const [choosingOrigin, setChoosingOrigin] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [matches, setMatches] = useState<Match[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchedRadius, setSearchedRadius] = useState<number | null>(null);
  const [noMatches, setNoMatches] = useState(false);
  const [matchId, setMatchId] = useState<string>();
  const [ready, setReady] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen) return;
    function onKeyDown(event: KeyboardEvent) { if (event.key === 'Escape') setFullscreen(false); }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  useEffect(() => {
    let active = true;
    let dispose: (() => void) | undefined;
    let revision = 0;
    let timer: number | undefined;
    let locationTimer: number | undefined;
    let mapTimer: number | undefined;

    loadAMap().then(AMap => {
      if (!active || !container.current) return;
      const center: [number, number] | undefined = initial ? [initial.longitude, initial.latitude] : undefined;
      const map = new AMap.Map(container.current, { zoom: center ? 16 : 12, center, resizeEnable: true });
      dispose = () => map.destroy();
      const geocoder = new AMap.Geocoder();
      const marker = new AMap.Marker(center ? { position: center } : undefined);
      let locationMarker: InstanceType<typeof AMap.Marker> | undefined;
      let markerPlaced = false;
      let currentLocation: LngLat | undefined;
      let currentCity = '';
      if (center) { map.add(marker); markerPlaced = true; }

      function showLocation(position: LngLat, label: string) {
        if (locationMarker) map.remove(locationMarker);
        const dot = document.createElement('span');
        dot.className = 'address-map-location-dot';
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', label);
        locationMarker = new AMap.Marker({ position, content: dot, anchor: 'center', zIndex: 200 });
        map.add(locationMarker);
      }

      function begin(onTimeout: () => void) {
        // 用户连续搜索或选点时，只处理最新请求的回调。
        const request = ++revision;
        window.clearTimeout(timer);
        setWaiting(true);
        setError('');
        timer = window.setTimeout(() => {
          revision++;
          setWaiting(false);
          onTimeout();
        }, 9000);
        return () => {
          if (!active || request !== revision) return false;
          window.clearTimeout(timer);
          setWaiting(false);
          return true;
        };
      }

      function selectPoint(lnglat: LngLat, match?: Match) {
        const point = { longitude: lnglat.getLng(), latitude: lnglat.getLat(), region: match?.region ?? '', addressLine: match?.address ?? '' };
        marker.setPosition(lnglat);
        if (!markerPlaced) { map.add(marker); markerPlaced = true; }
        setMatchId(match?.id);
        setSelection(point);
        const finish = begin(() => setError('查询地址超时，可以使用选点并手动填写地址。'));
        geocoder.getAddress(lnglat, (status, result) => {
          if (!finish()) return;
          const address = status === 'complete' && typeof result !== 'string' ? result.regeocode : undefined;
          const formatted = address?.formattedAddress?.trim();
          if (!formatted) { setError(amapServiceError(result) ?? '未查到该位置的地址，可以手动填写。'); return; }

          const { province, city, district } = address?.addressComponent ?? {};
          const region = [...new Set([province, typeof city === 'string' ? city : undefined, district].filter(Boolean))].join('');
          const addressLine = formatted.startsWith(region) ? formatted.slice(region.length).trim() : formatted;
          setSelection({ ...point, region: region.slice(0, 120), addressLine: (addressLine || formatted).slice(0, 200) });
        });
      }

      function updateLocationArea(component?: AddressComponent) {
        currentCity = getCity(component);
        if (currentCity && !cityEdited.current) setCity(currentCity);
        return `${currentCity}${component?.district ?? ''}`;
      }

      const select: Parameters<typeof map.on>[1] = ({ lnglat }) => {
        if (!pickingOrigin.current) { selectPoint(lnglat); return; }

        // 更正当前位置时同步更新红点和搜索起点，收货点仍需另行确认。
        pickingOrigin.current = false;
        setChoosingOrigin(false);
        currentLocation = lnglat;
        showLocation(lnglat, '手动更正的当前位置');
        currentCity = '';
        cityEdited.current = false;
        setCity('');
        setMatches([]);
        setNoMatches(false);
        setSearchedRadius(null);
        map.setZoomAndCenter(15, lnglat, true);
        setLocationMessage('已更正当前位置，附近搜索以新红点为准。');
        const finish = begin(() => {});
        geocoder.getAddress(lnglat, (status, result) => {
          if (!finish()) return;
          const area = updateLocationArea(status === 'complete' && typeof result !== 'string' ? result.regeocode?.addressComponent : undefined);
          if (area) setLocationMessage(`当前位置已更正为${area}，附近搜索以新红点为准。`);
        });
      };
      chooseMatch.current = match => {
        pickingOrigin.current = false;
        setChoosingOrigin(false);
        map.setZoomAndCenter(16, match.location);
        selectPoint(match.location, match);
      };

      locate.current = (force = false) => {
        pickingOrigin.current = false;
        setChoosingOrigin(false);
        setLocating(true);
        setLocationMessage('正在定位当前位置…');
        const revisionAtStart = revision;
        let complete = false;
        const finish = (message: string) => {
          if (!active || complete) return;
          complete = true;
          window.clearTimeout(locationTimer);
          setLocating(false);
          setLocationMessage(message);
        };
        locateDevice(force).then(located => {
          if (!active || complete) return;
          const position = located?.position;
          if (!position) {
            finish(locationMarker ? '重新定位失败，已保留上一次的位置。' : '未获取当前位置，可填写城市后搜索。');
            return;
          }

          const accuracy = located?.accuracy;
          // 误差较大的坐标只能辅助显示区域，不能作为 1 公里搜索的起点。
          const precise = typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= maxNearbyAccuracy;
          if (!precise && currentLocation) {
            finish('本次定位精度较低，已保留上一次的搜索起点。');
            return;
          }
          if (force) cityEdited.current = false;
          currentCity = '';
          if (!cityEdited.current) setCity('');
          clearResults();
          showLocation(position, precise ? '当前位置' : '设备估算位置');
          currentLocation = precise ? position : undefined;
          if (revision === revisionAtStart) {
            if (force) map.setCenter(position, true);
            else map.setZoomAndCenter(15, position, true);
          }
          const precision = typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 ? `，误差约 ${formatDistance(accuracy)}` : '，定位精度未知';
          locationTimer = window.setTimeout(() => finish(`已取得设备坐标${precision}，暂时无法识别区县。`), 8500);
          geocoder.getAddress(position, (addressStatus, addressResult) => {
            if (!active || complete) return;
            const component = addressStatus === 'complete' && typeof addressResult !== 'string'
              ? addressResult.regeocode?.addressComponent : undefined;
            const area = updateLocationArea(component);
            const label = area || '当前位置';
            finish(precise ? '' : `设备估算位置为${label}${precision}。可在地图上更正搜索起点。`);
          });
        });
      };

      search.current = (value, requestedCity, radius) => {
        const city = requestedCity || currentCity;
        if (!city && !currentLocation) { setError('请填写搜索城市，例如杭州市，或重新定位。'); return; }

        const origin = currentLocation;
        const nearby = origin && (!currentCity || !city || cityName(city) === cityName(currentCity)) ? origin : undefined;
        const service = new AMap.PlaceSearch({ city: city || undefined, citylimit: !!city, pageSize: 25 });
        setMatches([]);
        setNoMatches(false);
        setSearchedRadius(nearby ? radius : null);
        const finish = begin(() => setError('搜索超时，请稍后重试或在地图上选择。'));

        const receive: ServiceCallback = (status, result) => {
          if (!finish()) return;
          const pois = status === 'complete' && typeof result !== 'string' ? result.poiList?.pois ?? [] : [];
          if (status !== 'complete' && status !== 'no_data') {
            setError(amapServiceError(result) ?? '地点搜索失败，请稍后重试。');
            return;
          }

          // 复核高德结果的直线距离，附近搜索只展示本次范围内的地点。
          const ranked = pois.filter(poi => poi.location && (!nearby || !city || !poi.cityname || cityName(poi.cityname) === cityName(city))).map(poi => ({
            id: poi.id, name: poi.name, location: poi.location,
            region: [poi.cityname, poi.adname].filter(Boolean).join(''),
            address: typeof poi.address === 'string' ? poi.address : '',
            distance: origin ? distanceFrom(origin, poi.location) : null,
          })).filter(poi => !nearby || (poi.distance !== null && poi.distance <= radius))
            .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
          setMatches(ranked);
          setNoMatches(!ranked.length);
        };

        if (nearby) service.searchNearBy(value, nearby, radius, receive);
        else service.search(value, receive);
      };

      map.on('click', select);
      const startLocation = () => {
        map.off('complete', startLocation);
        window.clearTimeout(mapTimer);
        if (!active) return;
        setReady(true);
        locate.current?.();
      };
      // 等底图完成初始定位，再移动到设备坐标，避免地图默认中心覆盖设备定位。
      map.on('complete', startLocation);
      mapTimer = window.setTimeout(startLocation, 10000);
      dispose = () => { map.off('complete', startLocation); map.off('click', select); map.destroy(); };
    }).catch(error => {
      if (active) setError(error instanceof Error ? error.message : '高德地图加载失败。');
    });

    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(locationTimer);
      window.clearTimeout(mapTimer);
      search.current = null;
      locate.current = null;
      chooseMatch.current = null;
      dispose?.();
    };
  }, [initial]);

  function findAddress(radius: number = searchRadii[0]) {
    if (query.trim() && !waiting && !locating) {
      pickingOrigin.current = false;
      setChoosingOrigin(false);
      setHasSearched(true);
      search.current?.(query.trim(), city.trim(), radius);
    }
  }

  function clearResults() { setMatches([]); setSearchedRadius(null); setNoMatches(false); }
  function toggleLocationCorrection() {
    pickingOrigin.current = !choosingOrigin;
    setChoosingOrigin(!choosingOrigin);
  }

  const nextRadius = searchedRadius !== null ? searchRadii.find(radius => radius > searchedRadius) : undefined;
  const showResults = ready && (hasSearched || !!selection);

  return <section className="address-map" aria-label="高德地图选点">
    {ready && <div className="address-map-location">
      <div className="address-map-search">
        <input aria-label="搜索城市" placeholder="搜索城市，例如杭州市" value={city} maxLength={40} disabled={waiting}
          onChange={event => { cityEdited.current = true; setCity(event.target.value); clearResults(); }}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); findAddress(); } }} />
        <button className="secondary" type="button" disabled={locating || waiting} onClick={() => locate.current?.(true)}>{locating ? '定位中…' : '重新定位'}</button>
        {!showResults && <button className="secondary" type="button" onClick={onCancel}>收起地图</button>}
      </div>
      <div className="address-map-location-status">
        {(choosingOrigin || locationMessage) && <p className="muted" role="status">{choosingOrigin ? '点击地图更正当前位置。' : locationMessage}</p>}
        <button className="secondary" type="button" aria-pressed={choosingOrigin} disabled={locating || waiting} onClick={toggleLocationCorrection}>{choosingOrigin ? '取消更正' : '更正当前位置'}</button>
      </div>
    </div>}
    {!ready && <div className="address-map-location"><div><button className="secondary" type="button" onClick={onCancel}>收起地图</button></div></div>}
    <div className="address-map-workspace">
      <div className="address-map-view">
        {ready && <div className="address-map-search">
          <input aria-label="搜索地图地址" placeholder="输入地点、小区或街道" value={query} maxLength={120} disabled={waiting}
            onChange={event => { setQuery(event.target.value); clearResults(); }}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); findAddress(); } }} />
          <button className="secondary" type="button" disabled={!query.trim() || waiting || locating} onClick={() => findAddress()}>搜索</button>
        </div>}
        <div className="address-map-frame" hidden={!ready && Boolean(error)}>
          <div className={`address-map-viewport${fullscreen ? ' address-map-viewport-fullscreen' : ''}`}>
            <div ref={container} className="address-map-canvas" />
            {ready && <div className="address-map-display-actions" role="group" aria-label="地图显示">
              <button className="secondary address-map-icon-button" type="button" aria-label="地图内重新定位" title="重新定位" aria-busy={locating} disabled={locating || waiting} onClick={() => locate.current?.(true)}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                </svg>
              </button>
              <button className="secondary address-map-icon-button" type="button" aria-label={fullscreen ? '退出全屏' : '全屏地图'} onClick={() => setFullscreen(!fullscreen)}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={fullscreen ? 'M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5' : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5'} />
                </svg>
              </button>
            </div>}
          </div>
        </div>
      </div>
      {showResults && <section className="address-map-results-panel" aria-label={hasSearched ? '搜索结果' : '已选收货点'}>
        <header className="address-map-results-heading">
          <h3>{hasSearched ? '搜索结果' : '已选收货点'}</h3>
          {hasSearched && <span>{searchedRadius !== null && `${searchedRadius / 1000} 公里内 · `}{matches.length} 个地点</span>}
        </header>
        {matches.length ? <ol className="address-map-results" aria-label="地点搜索结果">
          {matches.map(match => <li key={match.id}>
            <button type="button" aria-pressed={matchId === match.id} onClick={() => chooseMatch.current?.(match)}>
              <span className="address-map-place"><strong>{match.name}</strong><small>{[match.region, match.address].filter(Boolean).join(' ')}</small></span>
              {match.distance !== null && <span className="address-map-distance">{formatDistance(match.distance)}</span>}
            </button>
          </li>)}
        </ol> : selection && !hasSearched ? <div className="address-map-empty muted">
          <p role="status">{waiting ? '正在查询收货点…' : selection.addressLine ? `${selection.region} ${selection.addressLine}` : '已标记地图上的收货点。'}</p>
        </div> : <div className="address-map-empty muted">
          <p>{waiting ? '正在查询地点…' : noMatches ? searchedRadius !== null
            ? `${searchedRadius / 1000} 公里内没有匹配地点。`
            : '当前城市没有匹配地点，请更换关键词。' : '搜索后，匹配地点会显示在这里。'}</p>
          {noMatches && nextRadius !== undefined && <button className="secondary" type="button" disabled={waiting || locating} onClick={() => findAddress(nextRadius)}>扩大至 {nextRadius / 1000} 公里</button>}
        </div>}
      </section>}
    </div>
    {(showResults || !ready || !!error) && <div className="address-map-footer">
      {error ? <p className="login-error" role="alert">{error}</p> : <p className="muted" role="status">
        {!ready ? '正在加载高德地图…' : hasSearched && selection?.addressLine ? `${selection.region} ${selection.addressLine}` : ''}
      </p>}
      {showResults && <div className="address-map-actions">
        <button className="secondary" type="button" onClick={onCancel}>取消</button>
        <button className="primary" type="button" disabled={!selection || waiting} onClick={() => { if (selection) onChoose(selection); }}>确认</button>
      </div>}
    </div>}
  </section>;
}

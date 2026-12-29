export type MapPoint = { longitude: number; latitude: number };

export type LngLat = { getLng(): number; getLat(): number };
type Coordinates = [number, number];
type MapClick = { lnglat: LngLat };
type MapInstance = {
  on(event: 'complete', listener: () => void): void;
  off(event: 'complete', listener: () => void): void;
  on(event: 'click', listener: (event: MapClick) => void): void;
  off(event: 'click', listener: (event: MapClick) => void): void;
  add(marker: Marker): void;
  remove(marker: Marker): void;
  setCenter(center: LngLat, immediately?: boolean): void;
  setZoomAndCenter(zoom: number, center: LngLat, immediately?: boolean): void;
  destroy(): void;
};
type Marker = { setPosition(location: LngLat): void };
export type AddressComponent = { province?: string; city?: string | string[]; district?: string };
type Place = { id: string; name: string; location: LngLat; address?: string | string[]; cityname?: string; adname?: string };
type Result = {
  info?: string;
  regeocode?: {
    formattedAddress?: string;
    addressComponent?: AddressComponent;
  };
  position?: LngLat;
  accuracy?: number;
  addressComponent?: AddressComponent;
  poiList?: { pois: Place[] };
};
export type ServiceCallback = (status: string, result: Result | string) => void;
type AMapSdk = {
  Map: new (container: HTMLDivElement, options: { zoom: number; center?: Coordinates; resizeEnable?: boolean }) => MapInstance;
  Marker: new (options?: { position: Coordinates | LngLat; content?: HTMLElement; anchor?: 'center'; zIndex?: number }) => Marker;
  Geocoder: new () => {
    getAddress(location: LngLat, callback: ServiceCallback): void;
  };
  Geolocation: new (options: {
    GeoLocationFirst: boolean; noIpLocate: number; convert: boolean; needAddress: boolean; timeout: number;
    enableHighAccuracy: boolean; maximumAge: number;
  }) => { getCurrentPosition(callback: ServiceCallback): void; };
  PlaceSearch: new (options: { city?: string; citylimit: boolean; pageSize: number }) => {
    search(keyword: string, callback: ServiceCallback): void;
    searchNearBy(keyword: string, center: LngLat, radius: number, callback: ServiceCallback): void;
  };
};

declare global {
  interface Window {
    AMap?: AMapSdk;
    _AMapSecurityConfig?: { serviceHost: string };
  }
}

let loading: Promise<AMapSdk> | undefined;

export function amapServiceError(result: Result | string): string | undefined {
  const info = typeof result === 'string' ? result : result.info;
  switch (info) {
    case 'INVALID_USER_SCODE':
    case 'INVALID_USER_JSCODE':
      return '高德地图安全密钥未通过校验，请检查 Web 端 Key 对应的安全密钥。';
    case 'INVALID_USER_KEY':
    case 'USERKEY_PLAT_NOMATCH':
      return '高德地图 Key 无效或应用类型不匹配，请检查 Web 端（JS API）配置。';
    case 'INVALID_USER_DOMAIN':
      return '当前域名未通过高德地图校验，请检查应用的域名配置。';
  }
}

export function distanceFrom(origin: LngLat, destination: LngLat) {
  const radians = Math.PI / 180;
  const lat1 = origin.getLat() * radians;
  const lat2 = destination.getLat() * radians;
  const longitudeDifference = (destination.getLng() - origin.getLng()) * radians;
  const arc = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(longitudeDifference / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, arc))));
}

async function initializeSdk(): Promise<AMapSdk> {
  const response = await fetch('/api/amap/config', { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('无法读取高德地图配置，请稍后重试。');
  const { key } = await response.json() as { key?: string | null };
  if (!key) throw new Error('高德地图尚未配置，可以继续手动填写地址。');

  // 高德 SDK 初始化时读取代理配置，因此要在插入 SDK 脚本前设置。
  window._AMapSecurityConfig = { serviceHost: `${window.location.origin}/_AMapService` };
  const url = new URL('https://webapi.amap.com/maps');
  url.search = new URLSearchParams({ v: '2.0', key, plugin: 'AMap.Geocoder,AMap.Geolocation,AMap.PlaceSearch' }).toString();

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url.href;
    script.async = true;
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('高德地图加载失败，可以继续手动填写地址。'));
    };
    const timeout = window.setTimeout(fail, 12000);
    script.onerror = fail;
    script.onload = () => {
      if (!window.AMap?.Map || !window.AMap.Geocoder || !window.AMap.Geolocation || !window.AMap.PlaceSearch) { fail(); return; }
      window.clearTimeout(timeout);
      resolve(window.AMap);
    };
    document.head.append(script);
  });
}

export function loadAMap(): Promise<AMapSdk> {
  if (window.AMap?.Map && window.AMap.Geocoder && window.AMap.Geolocation && window.AMap.PlaceSearch) return Promise.resolve(window.AMap);
  loading ??= initializeSdk().catch(error => { loading = undefined; throw error; });
  return loading;
}

type DeviceLocation = { position: LngLat; accuracy?: number };
let deviceRequest: Promise<DeviceLocation | null> | undefined;
let reuseUntil = 0;

export function locateDevice(force = false): Promise<DeviceLocation | null> {
  if (!force && deviceRequest && Date.now() < reuseUntil) return deviceRequest;

  // 进入地址页就开始定位，地图打开时复用同一个进行中的请求。
  reuseUntil = Number.POSITIVE_INFINITY;
  const request = loadAMap().then(AMap => new Promise<DeviceLocation | null>(resolve => {
    const geolocation = new AMap.Geolocation({
      GeoLocationFirst: true, noIpLocate: 3, convert: true, needAddress: false,
      enableHighAccuracy: true, maximumAge: 0, timeout: 10000,
    });
    const timer = window.setTimeout(() => resolve(null), 12000);
    geolocation.getCurrentPosition((status, result) => {
      window.clearTimeout(timer);
      const location = status === 'complete' && typeof result !== 'string' ? result : undefined;
      resolve(location?.position ? { position: location.position, accuracy: location.accuracy } : null);
    });
  })).catch(() => null).then(location => {
    if (deviceRequest === request) reuseUntil = Date.now() + (location ? 30000 : 5000);
    return location;
  });
  deviceRequest = request;
  return request;
}

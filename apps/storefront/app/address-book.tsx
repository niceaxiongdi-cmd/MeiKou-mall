'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AddressMap } from './address-map';
import { locateDevice, type MapPoint } from './amap-sdk';

export type AddressDetails = {
  recipient: string;
  phone: string;
  region: string;
  addressLine: string;
  longitude?: number | null;
  latitude?: number | null;
};
export type ShippingAddress = AddressDetails & { id: string };
type MapSession = { initial: MapPoint | null };

type Props = {
  addresses: ShippingAddress[];
  busy: boolean;
  onSave: (address: AddressDetails, id?: string) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
};

export function addressLabel(address: AddressDetails) {
  return `${address.recipient} · ${address.phone} · ${address.region} ${address.addressLine}`;
}

function AddressForm({ current, busy, onSave, onClose, mapSession, setMapSession }: {
  current?: ShippingAddress;
  busy: boolean;
  onSave: Props['onSave'];
  onClose: () => void;
  mapSession: MapSession | null;
  setMapSession: (session: MapSession | null) => void;
}) {
  const [region, setRegion] = useState(current?.region ?? '');
  const [addressLine, setAddressLine] = useState(current?.addressLine ?? '');
  const [point, setPoint] = useState<MapPoint | null>(current?.longitude != null && current.latitude != null
    ? { longitude: current.longitude, latitude: current.latitude } : null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mapSession || busy) return;
    const data = new FormData(event.currentTarget);
    const saved = await onSave({
      recipient: String(data.get('recipient')).trim(),
      phone: String(data.get('phone')).trim(),
      region: region.trim(),
      addressLine: addressLine.trim(),
      longitude: point?.longitude ?? null,
      latitude: point?.latitude ?? null,
    }, current?.id);
    if (saved) onClose();
  }

  return <form onSubmit={submit}>
    <label className="field">收货人<input name="recipient" autoComplete="shipping name" defaultValue={current?.recipient} required maxLength={60} /></label>
    <label className="field">联系手机<input name="phone" type="tel" autoComplete="shipping tel" defaultValue={current?.phone} required pattern="1[3-9][0-9]{9}" /></label>
    <div className="detail-actions">
      {!mapSession && <button className="secondary" type="button" disabled={busy} onClick={() => setMapSession({ initial: point })}>地图选点</button>}
      {point && <><span className="muted" role="status">已选收货点</span><button className="secondary" type="button" disabled={busy || !!mapSession} onClick={() => setPoint(null)}>清除选点</button></>}
    </div>
    {mapSession && <AddressMap initial={mapSession.initial} onCancel={() => setMapSession(null)} onChoose={selection => {
      const { longitude, latitude, region, addressLine } = selection;
      setPoint({ longitude, latitude });
      setRegion(region);
      setAddressLine(addressLine);
      setMapSession(null);
    }} />}
    <label className="field">省市区<input name="region" value={region} onChange={event => { setRegion(event.target.value); setPoint(null); }} required maxLength={120} /></label>
    <label className="field">详细地址<input name="addressLine" autoComplete="shipping address-line1" value={addressLine} onChange={event => setAddressLine(event.target.value)} required maxLength={200} /></label>
    <button className="primary" disabled={busy || !!mapSession}>保存地址</button>{' '}
    <button className="secondary" type="button" disabled={busy || !!mapSession} onClick={onClose}>取消编辑</button>
  </form>;
}

export function AddressBook({ addresses, busy, onSave, onRemove }: Props) {
  useEffect(() => { void locateDevice(); }, []);
  const [editing, setEditing] = useState<ShippingAddress | 'new' | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [mapSession, setMapSession] = useState<MapSession | null>(null);
  const actionsDisabled = busy || !!mapSession;
  const current = editing && editing !== 'new' ? editing : undefined;

  return <section className="panel">
    <h2>收货地址</h2>
    {addresses.length === 0 && <p className="muted">暂无收货地址。</p>}
    {addresses.map(address => <div className="cart-line" key={address.id}>
      <div><h3>{address.recipient} · {address.phone}</h3><p>{address.region} {address.addressLine}</p></div>
      <div className="detail-actions">
        <button className="secondary" disabled={actionsDisabled} onClick={() => { setEditing(address); setRemoving(null); }}>编辑</button>
        {removing === address.id ? <>
          <button className="secondary" disabled={actionsDisabled} onClick={async () => {
            if (await onRemove(address.id)) setRemoving(null);
          }}>确认删除</button>
          <button className="secondary" disabled={busy} onClick={() => setRemoving(null)}>取消</button>
        </> : <button className="secondary" disabled={actionsDisabled} onClick={() => { setEditing(null); setRemoving(address.id); }}>删除</button>}
      </div>
    </div>)}
    {editing ? <AddressForm key={current?.id ?? 'new'} current={current} busy={busy} onSave={onSave} onClose={() => setEditing(null)} mapSession={mapSession} setMapSession={setMapSession} />
      : <button className="secondary" disabled={busy} onClick={() => { setRemoving(null); setEditing('new'); }}>新增收货地址</button>}
  </section>;
}

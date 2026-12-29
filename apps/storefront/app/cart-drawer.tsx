'use client';

import { useEffect, useRef, type ReactNode } from 'react';

type Props = {
  open: boolean;
  onClose: () => void;
  count: number;
  reviewing: boolean;
  children: ReactNode;
  summary?: ReactNode;
};

export function CartDrawer({ open, onClose, count, reviewing, children, summary }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const panel = dialog.current;
    if (!panel || panel.open === open) return;
    if (open) panel.showModal();
    else panel.close();
  }, [open]);

  return <dialog
    ref={dialog}
    id="cart-drawer"
    className="cart-drawer"
    aria-labelledby="cart-drawer-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
  >
    <header className="cart-drawer-header">
      <div><h2 id="cart-drawer-title">{reviewing ? '确认订单' : '购物车'}</h2><p>{count} 项商品</p></div>
      <button className="secondary" type="button" aria-label="关闭购物车" onClick={onClose}>关闭</button>
    </header>
    <div className="cart-drawer-body" key={reviewing ? 'checkout' : 'cart'}>{children}</div>
    {summary && <footer className="checkout-panel cart-drawer-summary">{summary}</footer>}
  </dialog>;
}

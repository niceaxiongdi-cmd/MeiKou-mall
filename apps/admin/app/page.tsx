'use client';
import * as Tabs from '@radix-ui/react-tabs';
export default function AdminPage() {
  return <main className="mx-auto max-w-5xl px-6 py-12">
    <header className="border-b border-slate-200 pb-5"><h1 className="text-2xl font-bold">AI Mall 运营后台</h1><p className="mt-2 text-sm text-slate-500">开发环境 · 尚未开放真实管理操作</p></header>
    <Tabs.Root defaultValue="platform" className="mt-8 rounded-2xl bg-white p-6 shadow-sm">
      <Tabs.List aria-label="管理端角色预览" className="flex gap-2 border-b border-slate-200">
        <Tabs.Trigger value="platform" className="px-4 py-3 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-700">平台运营</Tabs.Trigger>
        <Tabs.Trigger value="merchant" className="px-4 py-3 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-700">商户工作台</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="platform" className="py-6"><h2 className="text-lg font-semibold">商户审核与平台治理</h2><p className="mt-2 text-slate-600">待接入平台身份认证、商户入驻审核及运营权限。</p></Tabs.Content>
      <Tabs.Content value="merchant" className="py-6"><h2 className="text-lg font-semibold">店铺与商品管理</h2><p className="mt-2 text-slate-600">待接入商户身份认证、店铺数据隔离及商品管理。</p></Tabs.Content>
    </Tabs.Root>
  </main>;
}

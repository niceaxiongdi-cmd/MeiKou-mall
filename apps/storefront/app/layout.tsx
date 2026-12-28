import type {Metadata} from 'next';
import './globals.css';
import './stage4.css';
import StorefrontApp from './storefront';
export const metadata:Metadata={title:'AI Mall | 发现好物',description:'多商户独立品牌商城'};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="zh-CN"><body><StorefrontApp/>{children}</body></html>;}

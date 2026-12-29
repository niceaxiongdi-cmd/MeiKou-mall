export function GET() {
  // 浏览器只需要 Web Key 来加载 SDK，安全密钥由地图代理在服务端读取。
  const key = process.env.AMAP_JS_API_KEY?.trim();
  const enabled = Boolean(key && process.env.AMAP_JS_SECURITY_CODE?.trim());
  return Response.json({ key: enabled ? key : null }, { headers: { 'Cache-Control': 'no-store' } });
}

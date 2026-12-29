const supportedServices = new Set(['geocode/regeo', 'place/around', 'place/text', 'assistant/coordinate/convert']);

export async function GET(request: Request, { params }: { params: Promise<{ service: string[] }> }) {
  const service = (await params).service.join('/');
  // 只代理收货点定位、地点检索和地址回填所使用的接口。
  if (!supportedServices.has(service)) return new Response(null, { status: 404 });

  const key = process.env.AMAP_JS_API_KEY?.trim();
  const securityCode = process.env.AMAP_JS_SECURITY_CODE?.trim();
  if (!key || !securityCode) return new Response(null, { status: 503 });

  const { searchParams } = new URL(request.url);
  // SDK 可能使用 JSONP，因此回调参数只允许合法的 JavaScript 函数名。
  const callback = searchParams.get('callback');
  if (callback !== null && !/^[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*$/.test(callback)) {
    return new Response(null, { status: 400 });
  }

  const upstream = new URL(`/v3/${service}`, 'https://restapi.amap.com');
  upstream.search = searchParams.toString();
  // 使用服务器配置覆盖同名参数，确保安全密钥只随请求发往高德。
  upstream.searchParams.set('key', key);
  upstream.searchParams.set('jscode', securityCode);

  try {
    const response = await fetch(upstream, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return new Response(null, { status: 502 });
    return new Response(response.body, {
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': callback ? 'application/javascript; charset=utf-8' : 'application/json; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}

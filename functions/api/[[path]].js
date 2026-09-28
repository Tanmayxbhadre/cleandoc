// Cloudflare Pages Function to proxy /api/* requests (GET, POST, PUT, DELETE, etc.)
// to the backend server seamlessly without 405 Method Not Allowed errors.

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const backendHost = "cleandoc-backend-usjtqd-f786fd-65-0-185-238.sslip.io";
  const targetUrl = `https://${backendHost}${url.pathname}${url.search}`;

  const requestHeaders = new Headers(context.request.headers);
  requestHeaders.set("Host", backendHost);

  const requestInit = {
    method: context.request.method,
    headers: requestHeaders,
    redirect: "follow"
  };

  if (["POST", "PUT", "PATCH", "DELETE"].includes(context.request.method.toUpperCase())) {
    requestInit.body = context.request.body;
    requestInit.duplex = "half";
  }

  try {
    const response = await fetch(targetUrl, requestInit);
    return response;
  } catch (error) {
    return new Response(JSON.stringify({ status: "error", message: error.message }), {
      status: 502,
      headers: { "Content-Type": "application/json" }
    });
  }
}

import http from 'node:http';

import worker from '../public/_worker.js';

const port = Number(process.env.CLOSED_SITE_PORT || 4173);

const server = http.createServer(async (request, response) => {
  const body = request.method === 'GET' || request.method === 'HEAD'
    ? undefined
    : request;
  const webRequest = new Request(`http://127.0.0.1:${port}${request.url}`, {
    method: request.method,
    headers: request.headers,
    body,
    duplex: body ? 'half' : undefined,
  });
  const webResponse = await worker.fetch(webRequest);
  response.writeHead(webResponse.status, Object.fromEntries(webResponse.headers));
  response.end(Buffer.from(await webResponse.arrayBuffer()));
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Closed-site preview: http://127.0.0.1:${port}`);
});

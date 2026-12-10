import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.mjs': ['app.mjs', 'text/javascript; charset=utf-8'],
};
const regions = new Set(['eastus', 'eastus2', 'westus', 'westus2', 'southcentralus', 'brazilsouth', 'westeurope', 'northeurope', 'uksouth', 'francecentral', 'swedencentral', 'australiaeast', 'japaneast', 'canadacentral']);

async function fetchPrices(region) {
  const url = new URL('https://prices.azure.com/api/retail/prices');
  url.searchParams.set('api-version', '2023-01-01-preview');
  url.searchParams.set('$filter', `serviceFamily eq 'AI + Machine Learning' and armRegionName eq '${region}' and priceType eq 'Consumption'`);
  let next = url.href;
  const items = [];
  let pages = 0;
  while (next) {
    const pageUrl = new URL(next);
    if (pageUrl.protocol !== 'https:' || pageUrl.hostname !== 'prices.azure.com' || pageUrl.pathname !== '/api/retail/prices' || ++pages > 100) {
      throw new Error('Paginação inválida na API de preços.');
    }
    const response = await fetch(pageUrl, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`API de preços respondeu com HTTP ${response.status}.`);
    const data = await response.json();
    if (!Array.isArray(data.Items)) throw new Error('Resposta inválida da API de preços.');
    items.push(...data.Items);
    next = data.NextPageLink;
  }
  return items;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET') {
    res.writeHead(405, { Allow: 'GET' }).end();
    return;
  }
  if (url.pathname === '/api/prices') {
    const region = url.searchParams.get('region');
    if (!regions.has(region)) {
      res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Região inválida.' }));
      return;
    }
    try {
      const items = await fetchPrices(region);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ items, fetchedAt: new Date().toISOString() }));
    } catch (error) {
      console.error('Erro ao consultar preços:', error);
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({ error: 'Não foi possível consultar a API de preços do Azure. Tente novamente.' }));
    }
    return;
  }
  const file = files[url.pathname];
  if (!file) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const contents = await readFile(join(root, file[0]));
    res.writeHead(200, { 'Content-Type': file[1], 'X-Content-Type-Options': 'nosniff' }).end(contents);
  } catch (error) {
    console.error('Erro ao abrir arquivo:', error);
    res.writeHead(500).end('Erro ao abrir a aplicação.');
  }
});

server.listen(process.env.PORT || 3000, process.env.HOST || '127.0.0.1', () => {
  console.log(`Azure AI Pricing Studio: http://localhost:${server.address().port}`);
});

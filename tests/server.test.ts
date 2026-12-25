import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMcpServer } from '../src/server.js';
import { auditHtml } from '../src/tools/audit-html.js';
import { auditPage } from '../src/tools/audit-page.js';
import { checkContrast } from '../src/tools/check-contrast.js';
import { searchCriteria } from '../src/tools/search-criteria.js';

const page = (body: string) =>
  `<!doctype html><html lang="en"><head><title>Fixture</title></head><body>${body}</body></html>`;

let site: Server;
let base: string;
let unexpectedRequests = 0;

beforeAll(async () => {
  site = createServer((request, response) => {
    const html = (status: number, body: string) => {
      response.writeHead(status, { 'content-type': 'text/html' });
      response.end(page(body));
    };
    switch (request.url) {
      case '/missing': return html(404, '<main><h1>Not found</h1></main>');
      case '/moved': response.writeHead(302, { location: '/missing' }); return response.end();
      case '/app': return html(200, `<main id="app"></main><script>
        onload = () => fetch('/data').then(() => {
          document.getElementById('app').innerHTML = '<button></button>';
        });</script>`);
      case '/data': return setTimeout(() => response.end('{}'), 300);
      default: unexpectedRequests += 1; return response.end();
    }
  });
  site.on('upgrade', (_request, socket) => { unexpectedRequests += 1; socket.destroy(); });
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
  base = `127.0.0.1:${(site.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => { site.close(() => resolve()); }));

const ids = (result: { violations: Array<{ id: string }> }) => result.violations.map(({ id }) => id);

describe('page scans', () => {
  it('includes content rendered after the page has loaded', async () => {
    expect(ids(await auditPage(`http://${base}/app`))).toContain('button-name');
  }, 30_000);

  it('reports redirects and warns about error pages', async () => {
    const result = await auditPage(`http://${base}/moved`);
    expect(result.finalUrl).toBe(`http://${base}/missing`);
    expect(result.httpStatus).toBe(404);
    expect(result.warnings.join()).toContain('HTTP 404');
  }, 30_000);
});

describe('HTML scans', () => {
  const small = 'style="width:10px;height:10px;padding:0;border:0"';
  const targets = page(`<main><button ${small} aria-label="a"></button><button ${small} aria-label="b"></button></main>`);

  it('reports the Level AA target size rule only from Level AA', async () => {
    expect(ids(await auditHtml(targets, { level: 'A' }))).not.toContain('target-size');
    expect(ids(await auditHtml(targets, { level: 'AA' }))).toContain('target-size');
  }, 30_000);

  it('skips document rules for fragments but not for documents', async () => {
    const fragment = await auditHtml('<header><button>Save</button></header>');
    expect(ids(fragment)).toEqual([]);
    expect(fragment.warnings.join()).toContain('fragment');
    expect(ids(await auditHtml('<html><body><p>Hi</p></body></html>')))
      .toEqual(expect.arrayContaining(['document-title', 'html-has-lang']));
  }, 30_000);

  it('blocks HTTP and WebSocket traffic', async () => {
    unexpectedRequests = 0;
    await auditHtml(page(`<main>Hi</main><img alt="" src="http://${base}/img">
      <script>fetch('http://${base}/leak'); new WebSocket('ws://${base}/leak');</script>`));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(unexpectedRequests).toBe(0);
  }, 30_000);
});

describe('local tools', () => {
  it('treats a level query as a level', () => {
    expect(searchCriteria('AA').map(({ level }) => level)).toEqual(['AA', 'AA', 'AA']);
    expect(searchCriteria('level a').every(({ level }) => level === 'A')).toBe(true);
  });

  it('never rounds a failing ratio up', () => {
    for (let value = 0; value < 256; value += 1) {
      const result = checkContrast(`#${value.toString(16).padStart(2, '0').repeat(3)}`, '#fff');
      expect(result.ratio >= 4.5).toBe(result.passesAA);
      expect(result.passesAAAForLargeText).toBe(result.passesAA);
    }
  });
});

describe('MCP server', () => {
  it('lists read-only tools, runs them and returns errors as tool results', async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([createMcpServer().connect(serverSide), client.connect(clientSide)]);

    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual([
      'audit_html', 'audit_page', 'check_contrast', 'generate_report', 'inspect_accessibility_tree', 'search_criteria',
    ]);
    expect(tools.every(({ annotations }) => annotations?.readOnlyHint === true)).toBe(true);

    const calls: Array<[string, Record<string, unknown>, string]> = [
      ['audit_page', { url: `http://${base}/app` }, 'button-name'],
      ['audit_html', { html: '<img src="x.png">' }, 'image-alt'],
      ['inspect_accessibility_tree', { url: `http://${base}/missing` }, 'Not found'],
      ['check_contrast', { foreground: '#000', background: '#fff' }, '21'],
      ['search_criteria', { query: '1.4.3' }, 'Contrast (Minimum)'],
      ['generate_report', { findings: [{ title: 'Empty button', severity: 'high', criteria: '4.1.2', recommendation: 'Add a label' }] }, '[HIGH]'],
    ];
    for (const [name, args, expected] of calls) {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError, name).toBeFalsy();
      expect(JSON.stringify(result.content), name).toContain(expected);
    }

    const refused = await client.callTool({ name: 'audit_page', arguments: { url: 'file:///etc/passwd' } });
    expect(refused.isError).toBe(true);
    await client.close();
  }, 60_000);
});

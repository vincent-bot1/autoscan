import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

describe('AutoScan Pro Server API Integration', () => {
  it('GET /api/health returns service status and Gemini key flag', async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'AutoScan Pro Server');
    assert.equal(typeof body.geminiKeyConfigured, 'boolean');
  });

  it('GET / serves HTML entry point with PWA meta tags and WebSocket-free Vite client shim', async () => {
    const res = await fetch(`${BASE_URL}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /<!doctype html>|<html/i);
    assert.match(html, /apple-touch-icon\.png/);
    assert.match(html, /manifest\.webmanifest/);

    const viteClientRes = await fetch(`${BASE_URL}/@vite/client`);
    assert.equal(viteClientRes.status, 200);
    const viteClientJs = await viteClientRes.text();
    assert.match(viteClientJs, /export function updateStyle/);
    assert.match(viteClientJs, /export function createHotContext/);
    assert.doesNotMatch(viteClientJs, /new WebSocket/);
  });

  it('GET /manifest.webmanifest and PWA icons are served cleanly', async () => {
    const manifestRes = await fetch(`${BASE_URL}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const manifest = (await manifestRes.json()) as Record<string, any>;
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/');
    assert.ok(typeof manifest.short_name === 'string' && manifest.short_name.length <= 12);
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

    const iconRes = await fetch(`${BASE_URL}/pwa-192x192.png`);
    assert.equal(iconRes.status, 200);
    const appleRes = await fetch(`${BASE_URL}/apple-touch-icon.png`);
    assert.equal(appleRes.status, 200);
  });

  it('GET /api/vin/:vin validates VIN format and proxies NHTSA vPIC', async () => {
    const badRes = await fetch(`${BASE_URL}/api/vin/INVALIDVIN`);
    assert.equal(badRes.status, 400);

    const res = await fetch(`${BASE_URL}/api/vin/3TMCZ5AN8MM192842`);
    assert.ok([200, 502, 504].includes(res.status));
    const body = (await res.json()) as Record<string, unknown>;
    if (res.status === 200) {
      assert.equal(body.vin, '3TMCZ5AN8MM192842');
      assert.equal(body.source, 'NHTSA vPIC Live');
    } else {
      assert.equal(typeof body.error, 'string');
    }
  });

  it('POST /api/ai/diagnose validates empty dtcCodes and executes or propagates error cleanly', async () => {
    const badRes = await fetch(`${BASE_URL}/api/ai/diagnose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dtcCodes: [] }),
    });
    assert.equal(badRes.status, 400);

    const res = await fetch(`${BASE_URL}/api/ai/diagnose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dtcCodes: ['P0300', 'P0171'],
        vehicle: {
          year: 2021,
          make: 'Toyota',
          model: 'Tacoma',
          engineType: '3.5L V6',
        },
      }),
    });

    assert.ok([200, 502, 503].includes(res.status));
    const body = (await res.json()) as Record<string, any>;
    if (res.status === 200) {
      assert.ok(Array.isArray(body.dtcCodes));
      assert.ok(typeof body.summary === 'string' && body.summary.length > 0);
      assert.ok(body.severityAssessment && typeof body.severityAssessment.level === 'string');
      assert.ok(Array.isArray(body.rootCauseProbabilities) && body.rootCauseProbabilities.length > 0);
      assert.ok(Array.isArray(body.sensorTestingGuidelines) && body.sensorTestingGuidelines.length > 0);
      assert.ok(Array.isArray(body.diyRepairGuide) && body.diyRepairGuide.length > 0);
      assert.ok(body.postRepairDriveCycle && Array.isArray(body.postRepairDriveCycle.steps));
    } else {
      assert.equal(typeof body.error, 'string');
    }
  });

  it('POST /api/ai/chat validates missing question and executes or propagates error cleanly', async () => {
    const badRes = await fetch(`${BASE_URL}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(badRes.status, 400);

    const res = await fetch(`${BASE_URL}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'What is normal fuel pressure for port injection?',
        dtcCodes: ['P0171'],
      }),
    });
    assert.ok([200, 502, 503].includes(res.status));
    const body = (await res.json()) as Record<string, unknown>;
    if (res.status === 200) {
      assert.equal(typeof body.answer, 'string');
      assert.ok((body.answer as string).length > 20);
      assert.equal(typeof body.timestamp, 'string');
    } else {
      assert.equal(typeof body.error, 'string');
    }
  });

  it('POST /api/obd/tcp-bridge/status validates host/port and reports unreachable adapter cleanly', async () => {
    const invalidRes = await fetch(`${BASE_URL}/api/obd/tcp-bridge/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host: 'bad host;', port: 99999 }),
    });
    assert.equal(invalidRes.status, 400);

    const res = await fetch(`${BASE_URL}/api/obd/tcp-bridge/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host: '127.0.0.1', port: 39999 }),
    });
    assert.ok(res.status === 424 || res.status === 408);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.success, false);
    assert.equal(typeof body.error, 'string');
  });

  it('GET /api/recalls validates parameters and proxies NHTSA Safety Recalls API', async () => {
    const badRes = await fetch(`${BASE_URL}/api/recalls?make=Toyota`);
    assert.equal(badRes.status, 400);

    const res = await fetch(`${BASE_URL}/api/recalls?make=Toyota&model=Tacoma&year=2021`);
    assert.ok([200, 502, 504].includes(res.status));
    const body = (await res.json()) as Record<string, unknown>;
    if (res.status === 200) {
      assert.equal(body.source, 'NHTSA Recalls API');
      assert.ok(Array.isArray(body.recalls));
    } else {
      assert.equal(typeof body.error, 'string');
    }
  });

  it('GET /api/complaints validates parameters and proxies NHTSA Owner Complaints API', async () => {
    const badRes = await fetch(`${BASE_URL}/api/complaints?make=Toyota`);
    assert.equal(badRes.status, 400);

    const res = await fetch(`${BASE_URL}/api/complaints?make=Toyota&model=Tacoma&year=2021`);
    assert.ok([200, 502, 504].includes(res.status));
    const body = (await res.json()) as Record<string, unknown>;
    if (res.status === 200) {
      assert.equal(body.source, 'NHTSA Complaints API');
      assert.ok(Array.isArray(body.complaints));
    } else {
      assert.equal(typeof body.error, 'string');
    }
  });
});

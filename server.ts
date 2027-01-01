/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import net from 'net';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();

// In AI Studio, the internal Node server must always run on port 3000.
// Cloud Run sets PORT=8080 for Nginx, so we must never attempt to bind to 8080.
const getPort = (): number => {
  const portArgIndex = process.argv.indexOf('--port');
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    return parseInt(process.argv[portArgIndex + 1], 10);
  }
  if (process.env.APP_PORT) {
    return parseInt(process.env.APP_PORT, 10);
  }
  const envPort = process.env.PORT ? parseInt(process.env.PORT, 10) : null;
  if (envPort && envPort !== 8080) {
    return envPort;
  }
  return 3000;
};

const PORT = getPort();
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '5mb' }));

// Allow Android/iOS Capacitor WebView origins
app.use('/api', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Initialize Google Gemini Client on server-side with required User-Agent header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function validateTcpTarget(host: unknown, port: unknown): { host: string; port: number } | { error: string } {
  if (typeof host !== 'string' || !host.trim() || host.length > 253 || !/^[A-Za-z0-9.:-]+$/.test(host.trim())) {
    return { error: 'Invalid host address. Provide a valid IP address or local hostname.' };
  }
  const parsedPort = typeof port === 'number' ? port : parseInt(String(port), 10);
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    return { error: 'Invalid TCP port. Must be an integer between 1 and 65535.' };
  }
  return { host: host.trim(), port: parsedPort };
}

/**
 * Health check endpoint
 */
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'AutoScan Pro Server',
    timestamp: new Date().toISOString(),
    geminiKeyConfigured: !!process.env.GEMINI_API_KEY,
  });
});

/**
 * Real US DOT NHTSA vPIC VIN Decoder Proxy
 * Fetches authoritative factory build specifications for any 17-character ISO 3779 VIN.
 */
app.get('/api/vin/:vin', async (req, res) => {
  const cleanVin = String(req.params.vin || '').trim().toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(cleanVin)) {
    return res.status(400).json({
      error: 'Invalid VIN format. Must be 17 alphanumeric characters excluding I, O, and Q.',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const nhtsaUrl = `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvaluesextended/${encodeURIComponent(cleanVin)}?format=json`;
    const upstream = await fetch(nhtsaUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!upstream.ok) {
      return res.status(502).json({
        error: `NHTSA vPIC upstream returned HTTP ${upstream.status}`,
      });
    }

    const payload = (await upstream.json()) as { Results?: Array<Record<string, string>> };
    const row = payload?.Results?.[0];
    if (!row || !row.Make) {
      return res.status(404).json({
        error: `No NHTSA factory record found for VIN ${cleanVin}`,
      });
    }

    const displacementL = row.DisplacementL ? `${parseFloat(row.DisplacementL).toFixed(1)} Liters` : 'Standard';
    const cylinders = parseInt(row.EngineCylinders, 10) || 4;
    const horsepower = parseInt(row.EngineHP, 10) || (cylinders >= 8 ? 380 : cylinders === 6 ? 280 : 185);
    const engineParts = [
      row.DisplacementL ? `${parseFloat(row.DisplacementL).toFixed(1)}L` : '',
      row.EngineConfiguration || '',
      row.EngineCylinders ? `${row.EngineCylinders}-Cyl` : '',
      row.EngineModel || '',
      row.Turbo && row.Turbo.toLowerCase().includes('yes') ? 'Turbo' : '',
    ].filter(Boolean);

    const fuelRaw = (row.FuelTypePrimary || 'Gasoline').toLowerCase();
    const fuelType: 'Gasoline' | 'Diesel' | 'Hybrid' | 'Flex-Fuel' =
      fuelRaw.includes('diesel') ? 'Diesel' :
      fuelRaw.includes('hybrid') || fuelRaw.includes('electric') ? 'Hybrid' :
      fuelRaw.includes('flex') || fuelRaw.includes('e85') ? 'Flex-Fuel' : 'Gasoline';

    const year = parseInt(row.ModelYear, 10) || new Date().getFullYear();

    return res.json({
      vin: cleanVin,
      make: row.Make,
      model: row.Model || 'Vehicle',
      year,
      trim: row.Trim || row.Series || 'Base Grade',
      engineType: engineParts.join(' ') || 'Standard Powertrain',
      engineDisplacement: displacementL,
      cylinders,
      horsepowerApprox: horsepower,
      fuelType,
      transmission: row.TransmissionStyle || 'Automatic Transmission',
      driveType: row.DriveType || '2WD / AWD',
      bodyClass: row.BodyClass || 'Passenger Vehicle',
      plantCountry: row.PlantCountry || 'Global Assembly',
      plantCity: [row.PlantCity, row.PlantState].filter(Boolean).join(', ') || undefined,
      gvwr: row.GVWR || 'Standard Class',
      ecuProtocolExpected: year >= 2008 ? 'ISO 15765-4 CAN (11 bit / 500k)' : 'SAE J1850 / ISO 9141-2',
      source: 'NHTSA vPIC Live',
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(502).json({
      error: `Failed to reach NHTSA vPIC VIN service: ${msg}`,
    });
  } finally {
    clearTimeout(timer);
  }
});

/**
 * Real US DOT NHTSA Safety Recalls Proxy
 * Fetches official manufacturer safety recalls by modelYear, make, and model.
 */
app.get('/api/recalls', async (req, res) => {
  const make = String(req.query.make || '').trim();
  const model = String(req.query.model || '').trim();
  const yearNum = parseInt(String(req.query.year || ''), 10);

  if (!make || !model || !Number.isInteger(yearNum) || yearNum < 1966 || yearNum > new Date().getFullYear() + 2) {
    return res.status(400).json({
      error: 'Valid query parameters required: make, model, and year (1966+).',
    });
  }

  // NHTSA expects simplified base model token (e.g. "Tacoma" instead of "Tacoma TRD Off-Road")
  const baseModel = model.split(/\s+/)[0].replace(/[^A-Za-z0-9-]/g, '') || model;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(baseModel)}&modelYear=${encodeURIComponent(String(yearNum))}`;
    const upstream = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!upstream.ok) {
      // NHTSA returns HTTP 400 with { Count: 0, results: [] } when a vehicle has zero recalls
      if (upstream.status === 400) {
        const errPayload = (await upstream.json().catch(() => null)) as {
          Count?: number;
          results?: unknown[];
        } | null;
        if (errPayload && Array.isArray(errPayload.results) && errPayload.results.length === 0) {
          return res.json({
            query: { make, model: baseModel, year: yearNum },
            count: 0,
            source: 'NHTSA Recalls API',
            recalls: [],
          });
        }
      }
      return res.status(502).json({
        error: `NHTSA Recalls upstream returned HTTP ${upstream.status}`,
      });
    }

    const payload = (await upstream.json()) as {
      Count?: number;
      results?: Array<{
        NHTSACampaignNumber?: string;
        Component?: string;
        Summary?: string;
        Consequence?: string;
        Remedy?: string;
        ReportReceivedDate?: string;
        Manufacturer?: string;
      }>;
    };

    const recalls = (payload.results || []).slice(0, 20).map((r) => ({
      nhtsaCampaignNumber: r.NHTSACampaignNumber || 'N/A',
      component: r.Component || 'Unspecified Component',
      summary: r.Summary || '',
      consequence: r.Consequence || '',
      remedy: r.Remedy || '',
      reportReceivedDate: r.ReportReceivedDate || '',
      manufacturer: r.Manufacturer || make,
    }));

    return res.json({
      query: { make, model: baseModel, year: yearNum },
      count: typeof payload.Count === 'number' ? payload.Count : recalls.length,
      source: 'NHTSA Recalls API',
      recalls,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(502).json({
      error: `Failed to reach NHTSA Recalls service: ${msg}`,
    });
  } finally {
    clearTimeout(timer);
  }
});

/**
 * Real US DOT NHTSA Owner Complaints Proxy
 * Fetches real-world reported component failures by modelYear, make, and model.
 */
app.get('/api/complaints', async (req, res) => {
  const make = String(req.query.make || '').trim();
  const model = String(req.query.model || '').trim();
  const yearNum = parseInt(String(req.query.year || ''), 10);

  if (!make || !model || !Number.isInteger(yearNum) || yearNum < 1966 || yearNum > new Date().getFullYear() + 2) {
    return res.status(400).json({
      error: 'Valid query parameters required: make, model, and year (1966+).',
    });
  }

  const baseModel = model.split(/\s+/)[0].replace(/[^A-Za-z0-9-]/g, '') || model;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const url = `https://api.nhtsa.gov/complaints/complaintsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(baseModel)}&modelYear=${encodeURIComponent(String(yearNum))}`;
    const upstream = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!upstream.ok) {
      // NHTSA can return HTTP 400 with { count: 0, results: [] } when no records match
      if (upstream.status === 400) {
        const errPayload = (await upstream.json().catch(() => null)) as {
          count?: number;
          results?: unknown[];
        } | null;
        if (errPayload && Array.isArray(errPayload.results) && errPayload.results.length === 0) {
          return res.json({
            query: { make, model: baseModel, year: yearNum },
            count: 0,
            source: 'NHTSA Complaints API',
            complaints: [],
          });
        }
      }
      return res.status(502).json({
        error: `NHTSA Complaints upstream returned HTTP ${upstream.status}`,
      });
    }

    const payload = (await upstream.json()) as {
      count?: number;
      results?: Array<{
        odiNumber?: number | string;
        components?: string;
        summary?: string;
        dateOfIncident?: string;
        crash?: boolean;
        fire?: boolean;
        numberOfInjuries?: number;
      }>;
    };

    const complaints = (payload.results || []).slice(0, 15).map((c) => ({
      odiNumber: String(c.odiNumber ?? 'N/A'),
      component: c.components || 'General',
      summary: c.summary || '',
      dateOfIncident: c.dateOfIncident || '',
      crash: Boolean(c.crash),
      fire: Boolean(c.fire),
      injuries: Number(c.numberOfInjuries) || 0,
    }));

    return res.json({
      query: { make, model: baseModel, year: yearNum },
      count: typeof payload.count === 'number' ? payload.count : complaints.length,
      source: 'NHTSA Complaints API',
      complaints,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(502).json({
      error: `Failed to reach NHTSA Complaints service: ${msg}`,
    });
  } finally {
    clearTimeout(timer);
  }
});

/**
 * Real TCP Socket Bridge Status Checker
 * Probes whether the ELM327 Wi-Fi adapter (e.g. 192.168.0.10:35000) is reachable via TCP
 */
app.post('/api/obd/tcp-bridge/status', (req, res) => {
  const { host = '192.168.0.10', port = 35000 } = req.body ?? {};
  const validated = validateTcpTarget(host, port);
  if ('error' in validated) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  const socket = new net.Socket();
  let resolved = false;
  socket.setTimeout(2500);

  socket.connect(validated.port, validated.host, () => {
    if (!resolved) {
      resolved = true;
      socket.destroy();
      res.json({ success: true, message: `Connected to TCP socket at ${validated.host}:${validated.port}` });
    }
  });

  socket.on('timeout', () => {
    if (!resolved) {
      resolved = true;
      socket.destroy();
      res.status(408).json({ success: false, error: `Connection timed out to ${validated.host}:${validated.port}` });
    }
  });

  socket.on('error', (err) => {
    if (!resolved) {
      resolved = true;
      socket.destroy();
      res.status(424).json({ success: false, error: err.message });
    }
  });
});

/**
 * Real TCP Socket Bridge Command Dispatcher
 */
app.post('/api/obd/command', (req, res) => {
  const { host = '192.168.0.10', port = 35000, command = 'ATI' } = req.body ?? {};
  const validated = validateTcpTarget(host, port);
  if ('error' in validated) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  if (typeof command !== 'string' || !command.trim() || command.length > 64 || !/^[A-Za-z0-9\s?]+$/.test(command.trim())) {
    return res.status(400).json({ success: false, error: 'Invalid OBD-II/AT command format.' });
  }

  const socket = new net.Socket();
  let buffer = '';
  let resolved = false;
  socket.setTimeout(3000);

  socket.connect(validated.port, validated.host, () => {
    socket.write(`${command.trim()}\r`);
  });

  socket.on('data', (data) => {
    buffer += data.toString('ascii');
    if (buffer.includes('>')) {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        res.json({ success: true, response: buffer });
      }
    }
  });

  socket.on('timeout', () => {
    if (!resolved) {
      resolved = true;
      socket.destroy();
      res.status(408).json({ success: false, error: `Timeout waiting for response from ${validated.host}:${validated.port}` });
    }
  });

  socket.on('error', (err) => {
    if (!resolved) {
      resolved = true;
      socket.destroy();
      res.status(424).json({ success: false, error: err.message });
    }
  });
});

const DIAGNOSTIC_REPORT_SCHEMA = {
  type: 'object',
  properties: {
    dtcCodes: {
      type: 'array',
      items: { type: 'string' },
      description: 'The DTC codes analyzed',
    },
    summary: {
      type: 'string',
      description: 'Executive diagnostic summary of the vehicle fault',
    },
    severityAssessment: {
      type: 'object',
      properties: {
        level: { type: 'string', description: 'Low, Moderate, Severe, or Critical' },
        milState: { type: 'string', description: 'Steady, Flashing, or Off' },
        catalyticRisk: { type: 'boolean', description: 'Whether unburnt fuel poses catalytic converter risk' },
        immediateAction: { type: 'string', description: 'Immediate recommendation to the driver' },
      },
      required: ['level', 'milState', 'catalyticRisk', 'immediateAction'],
    },
    rootCauseProbabilities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          cause: { type: 'string' },
          probabilityPct: { type: 'number' },
          description: { type: 'string' },
          symptoms: { type: 'array', items: { type: 'string' } },
        },
        required: ['cause', 'probabilityPct', 'description', 'symptoms'],
      },
    },
    sensorTestingGuidelines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sensorName: { type: 'string' },
          testType: { type: 'string' },
          multimeterSpec: { type: 'string' },
          testSteps: { type: 'array', items: { type: 'string' } },
          wireColorOrPin: { type: 'string' },
        },
        required: ['sensorName', 'testType', 'multimeterSpec', 'testSteps', 'wireColorOrPin'],
      },
    },
    diyRepairGuide: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          stepNumber: { type: 'number' },
          title: { type: 'string' },
          toolsNeeded: { type: 'array', items: { type: 'string' } },
          instructions: { type: 'string' },
          safetyWarning: { type: 'string' },
          estimatedTimeMinutes: { type: 'number' },
        },
        required: ['stepNumber', 'title', 'toolsNeeded', 'instructions', 'estimatedTimeMinutes'],
      },
    },
    postRepairDriveCycle: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        steps: { type: 'array', items: { type: 'string' } },
        monitorsResetAdvice: { type: 'string' },
      },
      required: ['summary', 'steps', 'monitorsResetAdvice'],
    },
  },
  required: [
    'dtcCodes',
    'summary',
    'severityAssessment',
    'rootCauseProbabilities',
    'sensorTestingGuidelines',
    'diyRepairGuide',
    'postRepairDriveCycle',
  ],
};

/**
 * AI Diagnostics Engine Endpoint (Gemini Interactions API)
 * Synthesizes multi-PID anomalies, freeze-frame telemetry, and DTCs into structured OEM diagnostic reports.
 */
app.post('/api/ai/diagnose', async (req, res) => {
  try {
    const { dtcCodes = [], freezeFrame = null, livePIDs = null, vehicle = null } = req.body ?? {};

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets.',
      });
    }

    if (!Array.isArray(dtcCodes) || dtcCodes.length === 0) {
      return res.status(400).json({
        error: 'At least one Diagnostic Trouble Code (DTC) is required for analysis.',
      });
    }

    const vehicleContext = vehicle
      ? `Vehicle: ${vehicle.year || ''} ${vehicle.make || ''} ${vehicle.model || ''} | Engine: ${vehicle.engineType || 'Standard'} | Fuel: ${vehicle.fuelType || 'Gasoline'} | VIN: ${vehicle.vin || 'N/A'}`
      : 'Vehicle: Standard OBD-II Vehicle';

    const freezeFrameContext = freezeFrame
      ? `Freeze Frame Snapshot at Fault Trigger (${freezeFrame.dtcTrigger || dtcCodes[0]}):
- Engine RPM: ${freezeFrame.rpm ?? 'N/A'} RPM
- Vehicle Speed: ${freezeFrame.speed ?? 0} km/h
- Coolant Temperature: ${freezeFrame.coolantTemp ?? 'N/A'} °C
- Calculated Engine Load: ${freezeFrame.engineLoad ?? 'N/A'} %
- Short-Term Fuel Trim Bank 1 (STFT): ${freezeFrame.stftBank1 ?? 'N/A'} %
- Long-Term Fuel Trim Bank 1 (LTFT): ${freezeFrame.ltftBank1 ?? 'N/A'} %
- Throttle Position: ${freezeFrame.throttlePos ?? 'N/A'} %
- Fuel Pressure: ${freezeFrame.fuelPressureKpa ?? 'N/A'} kPa
- Intake Air Temperature: ${freezeFrame.intakeTemp ?? 'N/A'} °C
- Mass Airflow (MAF): ${freezeFrame.mafFlowGps ?? 'N/A'} g/s`
      : 'Freeze Frame: Not recorded by ECU';

    const liveContext = livePIDs
      ? `Current Live Telemetry:
- Current RPM: ${livePIDs.rpm} RPM
- Coolant Temp: ${livePIDs.coolantTemp} °C
- STFT1: ${livePIDs.stft1} %, LTFT1: ${livePIDs.ltft1} %
- MAP: ${livePIDs.intakeManifoldPressure ?? 'N/A'} kPa | Timing Advance: ${livePIDs.timingAdvance ?? 'N/A'}°
- Battery Voltage: ${livePIDs.batteryVoltage} V`
      : '';

    const prompt = `Analyze the following automotive OBD-II diagnostic telemetry:

${vehicleContext}
Diagnostic Trouble Codes: ${dtcCodes.join(', ')}

${freezeFrameContext}

${liveContext}

Deliver a complete OEM-level diagnostic breakdown covering:
1. Severity Assessment ('Low', 'Moderate', 'Severe', or 'Critical'), MIL state, catalytic converter risk, and immediate driver action.
2. Root-Cause Probability Ranking summing to 100% with clear mechanical explanations and physical symptoms.
3. Multimeter / Oscilloscope Sensor Testing Guidelines with resistance/voltage specifications, pinouts/wire colors, and step-by-step bench checks.
4. Step-by-Step DIY Component Replacement Guide with tools, safety warnings, and time estimates.
5. Recommended Post-Repair OBD-II Drive Cycle to verify I/M readiness monitors.`;

    const candidateModels: Array<{ model: string; timeoutMs: number }> = [
      { model: 'gemini-4-hydrogen', timeoutMs: 18000 },
      { model: 'gemini-3.5-flash-lite', timeoutMs: 12000 },
    ];

    let outputText: string | undefined;
    let lastError: unknown = null;

    for (const candidate of candidateModels) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`AI request timeout (${candidate.model})`)), candidate.timeoutMs)
        );

        const interactionPromise = ai.interactions.create({
          model: candidate.model,
          input: prompt,
          system_instruction: 'You are an ASE Master Certified Automotive Diagnostic Technician and Embedded Systems Engineer. Return precise OEM diagnostic workflows in valid JSON matching the requested schema.',
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: DIAGNOSTIC_REPORT_SCHEMA,
          },
        });

        const interaction = await Promise.race([interactionPromise, timeoutPromise]);
        if (interaction && interaction.output_text) {
          outputText = interaction.output_text.trim();
          break;
        }
      } catch (err) {
        lastError = err;
        console.warn(`[AutoScan AI Diagnose] ${candidate.model} attempt failed:`, err instanceof Error ? err.message : err);
      }
    }

    if (!outputText) {
      const msg = lastError instanceof Error ? lastError.message : 'Upstream Gemini diagnostic model did not respond';
      return res.status(502).json({
        error: 'AI diagnostic generation failed',
        details: msg,
      });
    }

    const parsedJson = JSON.parse(outputText);
    parsedJson.analysisTimestamp = new Date().toISOString();
    return res.json(parsedJson);
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error('Error generating AI diagnosis:', error);
    return res.status(500).json({
      error: 'Failed to generate AI diagnosis',
      details: errorMsg,
    });
  }
});

/**
 * AI Master Mechanic Interactive Q&A Endpoint (Gemini Interactions API)
 */
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { question, dtcCodes = [], vehicle = null, freezeFrame = null } = req.body ?? {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Question string is required' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets.' });
    }

    const vehicleContext = vehicle
      ? `${vehicle.year} ${vehicle.make} ${vehicle.model} (${vehicle.engineType})`
      : 'Modern OBD-II vehicle';

    const systemInstruction = `You are an ASE-Certified Master Automotive Technician and Electrical Specialist for AutoScan Pro.
Assisting a technician working on: ${vehicleContext}.
Active Diagnostic Trouble Codes: ${Array.isArray(dtcCodes) && dtcCodes.length > 0 ? dtcCodes.join(', ') : 'None'}.
Freeze Frame: ${freezeFrame ? JSON.stringify(freezeFrame) : 'Not available'}.

Provide concise, practical, OEM-accurate technical guidance (include torque specs in ft-lbs/Nm, fuse/relay checks, multimeter probe specs, and safety notes). Keep formatting crisp with short bullets.`;

    const candidateModels: Array<{ model: string; timeoutMs: number }> = [
      { model: 'gemini-4-hydrogen', timeoutMs: 14000 },
      { model: 'gemini-3.5-flash-lite', timeoutMs: 10000 },
    ];

    let outputText: string | undefined;
    let lastError: unknown = null;

    for (const candidate of candidateModels) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`AI request timeout (${candidate.model})`)), candidate.timeoutMs)
        );

        const interactionPromise = ai.interactions.create({
          model: candidate.model,
          input: question.trim(),
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'low' },
          store: false,
        });

        const interaction = await Promise.race([interactionPromise, timeoutPromise]);
        if (interaction && interaction.output_text) {
          outputText = interaction.output_text.trim();
          break;
        }
      } catch (err) {
        lastError = err;
        console.warn(`[AutoScan AI Chat] ${candidate.model} attempt failed:`, err instanceof Error ? err.message : err);
      }
    }

    if (!outputText) {
      const msg = lastError instanceof Error ? lastError.message : 'Upstream Gemini chat model failed';
      return res.status(502).json({ error: 'AI chat failed', details: msg });
    }

    return res.json({
      answer: outputText,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    return res.status(500).json({ error: 'Chat failed', details: errorMsg });
  }
});

/**
 * Setup Vite dev server or static files
 */
async function startServer() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Zero-WebSocket client shim when HMR is disabled
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    // Ensure direct /sw.js probes (e.g. PWABuilder, Lighthouse) receive JS instead of Vite SPA HTML
    app.get('/sw.js', (_req, res, next) => {
      const swCandidates = [
        path.resolve(process.cwd(), 'dist', 'sw.js'),
        path.resolve(process.cwd(), 'dev-dist', 'sw.js'),
      ];
      const swFile = swCandidates.find(p => fs.existsSync(p));
      if (swFile) {
        res.set({
          'Content-Type': 'application/javascript; charset=utf-8',
          'Service-Worker-Allowed': '/',
          'Cache-Control': 'no-cache',
        });
        return res.sendFile(swFile);
      }
      next();
    });

    // Provide /manifest.json alias for legacy PWA scanners
    app.get('/manifest.json', (_req, res) => {
      res.redirect(302, '/manifest.webmanifest');
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (/\.(js|css|json|webmanifest|png|jpg|jpeg|svg|ico|woff2?)$/i.test(url.split('?')[0])) {
        return res.status(404).end();
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        if (fs.existsSync(indexPath)) {
          let template = fs.readFileSync(indexPath, 'utf-8');
          template = await vite.transformIndexHtml(url, template);
          res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
        } else {
          next();
        }
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');

    // Provide /manifest.json alias pointing to built manifest.webmanifest
    app.get('/manifest.json', (_req, res) => {
      const manifestPath = path.resolve(distPath, 'manifest.webmanifest');
      if (fs.existsSync(manifestPath)) {
        res.set({
          'Content-Type': 'application/manifest+json; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        return res.sendFile(manifestPath);
      }
      res.status(404).end();
    });

    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      if (/\.(js|css|json|webmanifest|png|jpg|jpeg|svg|ico|woff2?)$/i.test(req.path)) {
        return res.status(404).end();
      }
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`AutoScan Pro fullstack server running on http://0.0.0.0:${PORT}`);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use.`);
    } else {
      console.error('Server error:', err);
    }
  });
}

startServer();

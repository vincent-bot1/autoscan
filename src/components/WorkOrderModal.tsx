/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { AIDiagnosticReport, DTCFault, VehicleProfile } from '../types/obd';
import { ClipboardCheck, Copy, Plus, Printer, Trash2, Wrench, X } from 'lucide-react';

interface WorkOrderLineItem {
  id: string;
  description: string;
  partsCostUsd: number;
  laborHours: number;
}

interface WorkOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: VehicleProfile;
  activeDTCs: DTCFault[];
  pendingDTCs: DTCFault[];
  aiReport?: AIDiagnosticReport | null;
}

export const WorkOrderModal: React.FC<WorkOrderModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  activeDTCs,
  pendingDTCs,
  aiReport,
}) => {
  const [shopName, setShopName] = useState('AutoScan Pro Service Bay');
  const [techName, setTechName] = useState('Lead Diagnostic Technician');
  const [laborRate, setLaborRate] = useState(125);
  const [taxRatePct, setTaxRatePct] = useState(8);
  const [customerNotes, setCustomerNotes] = useState('');
  const [copied, setCopied] = useState(false);

  const initialLines = useMemo<WorkOrderLineItem[]>(() => {
    const lines: WorkOrderLineItem[] = [
      {
        id: 'wo-diag',
        description: 'OBD-II Electronic Diagnostic Scan & Verification',
        partsCostUsd: 0,
        laborHours: 1.0,
      },
    ];
    for (const dtc of [...activeDTCs, ...pendingDTCs].slice(0, 4)) {
      const estParts = dtc.severity === 'Critical' ? 220 : dtc.severity === 'Severe' ? 160 : 85;
      const estHours = dtc.severity === 'Critical' ? 2.5 : dtc.severity === 'Severe' ? 1.8 : 1.0;
      lines.push({
        id: `wo-${dtc.status}-${dtc.code}`,
        description: `[${dtc.code}] Diagnose & Service — ${dtc.description}`,
        partsCostUsd: estParts,
        laborHours: estHours,
      });
    }
    if (aiReport?.rootCauseProbabilities[0] && lines.length === 1) {
      lines.push({
        id: 'wo-ai-1',
        description: aiReport.rootCauseProbabilities[0].cause,
        partsCostUsd: 120,
        laborHours: 1.5,
      });
    }
    return lines;
  }, [activeDTCs, pendingDTCs, aiReport]);

  const [lines, setLines] = useState<WorkOrderLineItem[]>(initialLines);
  const [newDesc, setNewDesc] = useState('');
  const [newParts, setNewParts] = useState('0');
  const [newHours, setNewHours] = useState('1.0');

  // Re-seed lines when modal opens for a new fault set
  React.useEffect(() => {
    if (isOpen) setLines(initialLines);
  }, [isOpen, initialLines]);

  if (!isOpen) return null;

  const totalParts = lines.reduce((sum, l) => sum + (Number(l.partsCostUsd) || 0), 0);
  const totalHours = lines.reduce((sum, l) => sum + (Number(l.laborHours) || 0), 0);
  const totalLabor = totalHours * laborRate;
  const subtotal = totalParts + totalLabor;
  const tax = (totalParts * taxRatePct) / 100;
  const grandTotal = subtotal + tax;

  const addLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;
    setLines(prev => [
      ...prev,
      {
        id: `wo-custom-${Date.now()}`,
        description: newDesc.trim(),
        partsCostUsd: Math.max(0, parseFloat(newParts) || 0),
        laborHours: Math.max(0, parseFloat(newHours) || 0),
      },
    ]);
    setNewDesc('');
    setNewParts('0');
    setNewHours('1.0');
  };

  const updateLine = (id: string, field: keyof WorkOrderLineItem, value: string | number) => {
    setLines(prev => prev.map(l => (l.id === id ? { ...l, [field]: value } : l)));
  };

  const removeLine = (id: string) => {
    setLines(prev => prev.filter(l => l.id !== id));
  };

  const handleCopySummary = async () => {
    const summary = [
      `WORK ORDER ESTIMATE — ${shopName}`,
      `Vehicle: ${vehicle.year} ${vehicle.make} ${vehicle.model} (VIN: ${vehicle.vin})`,
      `Technician: ${techName} | Date: ${new Date().toISOString().slice(0, 10)}`,
      ``,
      ...lines.map(
        l =>
          `- ${l.description}: Parts $${l.partsCostUsd.toFixed(2)} + ${l.laborHours.toFixed(1)}h labor ($${(l.laborHours * laborRate).toFixed(2)})`
      ),
      ``,
      `DIY Parts Estimate: $${totalParts.toFixed(2)}`,
      `Shop Labor (${totalHours.toFixed(1)}h @ $${laborRate}/h): $${totalLabor.toFixed(2)}`,
      `Parts Tax (${taxRatePct}%): $${tax.toFixed(2)}`,
      `Total Shop Estimate: $${grandTotal.toFixed(2)}`,
      customerNotes ? `Notes: ${customerNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative w-full max-w-3xl bg-[#0d121d] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 bg-[#080d16] border-b border-white/[0.08] print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Technician Work Order &amp; Repair Estimate
              </h3>
              <p className="text-[11px] text-slate-400">
                Compare DIY parts cost vs full shop labor &amp; print customer approval sheet
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold"
            >
              {copied ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
              <span>{copied ? 'Copied' : 'Copy Estimate'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-1.5 min-h-[36px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs uppercase tracking-wider"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Work Order Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-slate-200 print:p-0 print:bg-white print:text-black">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
            <div>
              <label className="text-[10px] text-slate-500 uppercase block mb-1">Shop Name</label>
              <input
                type="text"
                value={shopName}
                onChange={e => setShopName(e.target.value)}
                className="w-full bg-[#080d16] print:bg-white text-white print:text-black px-2.5 py-1.5 rounded-lg border border-white/[0.08] print:border-gray-300"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500 uppercase block mb-1">Technician</label>
              <input
                type="text"
                value={techName}
                onChange={e => setTechName(e.target.value)}
                className="w-full bg-[#080d16] print:bg-white text-white print:text-black px-2.5 py-1.5 rounded-lg border border-white/[0.08] print:border-gray-300"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500 uppercase block mb-1">Labor Rate ($/hr)</label>
              <input
                type="number"
                min={0}
                value={laborRate}
                onChange={e => setLaborRate(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-[#080d16] print:bg-white text-white print:text-black px-2.5 py-1.5 rounded-lg border border-white/[0.08] print:border-gray-300 tabular-nums"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500 uppercase block mb-1">Parts Tax (%)</label>
              <input
                type="number"
                min={0}
                max={25}
                step={0.5}
                value={taxRatePct}
                onChange={e => setTaxRatePct(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-[#080d16] print:bg-white text-white print:text-black px-2.5 py-1.5 rounded-lg border border-white/[0.08] print:border-gray-300 tabular-nums"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#080d16] print:bg-gray-50 border border-white/[0.06] print:border-gray-300 text-xs font-mono flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-white print:text-black">
              {vehicle.year} {vehicle.make} {vehicle.model}
            </span>
            <span className="text-slate-400 print:text-gray-600">VIN: {vehicle.vin}</span>
            <span className="text-cyan-400 print:text-blue-700">{new Date().toLocaleDateString()}</span>
          </div>

          {/* Line Items Table */}
          <div className="space-y-2">
            {lines.map(line => (
              <div
                key={line.id}
                className="p-2.5 rounded-lg bg-[#080d16] print:bg-white border border-white/[0.05] print:border-gray-300 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs font-mono"
              >
                <input
                  type="text"
                  value={line.description}
                  onChange={e => updateLine(line.id, 'description', e.target.value)}
                  className="sm:col-span-6 bg-transparent text-white print:text-black focus:outline-none border-b border-transparent focus:border-cyan-500/40"
                />
                <div className="sm:col-span-2 flex items-center gap-1">
                  <span className="text-slate-500">$</span>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={line.partsCostUsd}
                    onChange={e => updateLine(line.id, 'partsCostUsd', Math.max(0, parseFloat(e.target.value) || 0))}
                    aria-label="Parts cost"
                    className="w-full bg-[#0d121d] print:bg-white text-emerald-400 print:text-emerald-800 px-1.5 py-1 rounded border border-white/[0.06] tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={line.laborHours}
                    onChange={e => updateLine(line.id, 'laborHours', Math.max(0, parseFloat(e.target.value) || 0))}
                    aria-label="Labor hours"
                    className="w-full bg-[#0d121d] print:bg-white text-cyan-300 print:text-blue-800 px-1.5 py-1 rounded border border-white/[0.06] tabular-nums"
                  />
                  <span className="text-slate-500">h</span>
                </div>
                <div className="sm:col-span-2 flex items-center justify-end gap-2">
                  <span className="text-white print:text-black font-bold tabular-nums">
                    ${(line.partsCostUsd + line.laborHours * laborRate).toFixed(0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLine(line.id)}
                    className="p-1 text-slate-500 hover:text-red-400 print:hidden"
                    aria-label="Remove line item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {/* Add Line Item Form */}
            <form onSubmit={addLine} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 print:hidden text-xs font-mono">
              <input
                type="text"
                placeholder="Add repair or part line item..."
                value={newDesc}
                onChange={e => setNewDesc(e.target.value)}
                className="sm:col-span-6 bg-[#080d16] text-white px-2.5 py-1.5 rounded-lg border border-white/[0.08]"
              />
              <input
                type="number"
                step="1"
                placeholder="Parts $"
                value={newParts}
                onChange={e => setNewParts(e.target.value)}
                className="sm:col-span-2 bg-[#080d16] text-white px-2 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
              />
              <input
                type="number"
                step="0.1"
                placeholder="Hours"
                value={newHours}
                onChange={e => setNewHours(e.target.value)}
                className="sm:col-span-2 bg-[#080d16] text-white px-2 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
              />
              <button
                type="submit"
                className="sm:col-span-2 flex items-center justify-center gap-1 py-1.5 min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>

          {/* Customer Notes */}
          <div>
            <label className="text-[10px] text-slate-500 uppercase font-mono block mb-1">
              Customer Approval / Technician Notes
            </label>
            <textarea
              rows={2}
              value={customerNotes}
              onChange={e => setCustomerNotes(e.target.value)}
              placeholder="Recommended follow-up, warranty note, or parts availability..."
              className="w-full bg-[#080d16] print:bg-white text-white print:text-black px-3 py-2 rounded-lg border border-white/[0.08] print:border-gray-300 text-xs"
            />
          </div>

          {/* Totals Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="p-3 rounded-xl bg-[#080d16] print:bg-gray-50 border border-emerald-500/25">
              <span className="text-[10px] text-slate-500 uppercase block">DIY Parts Only</span>
              <span className="text-lg font-bold text-emerald-400 print:text-emerald-700 tabular-nums">
                ${totalParts.toFixed(2)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#080d16] print:bg-gray-50 border border-white/[0.06]">
              <span className="text-[10px] text-slate-500 uppercase block">Shop Labor ({totalHours.toFixed(1)}h)</span>
              <span className="text-lg font-bold text-cyan-400 print:text-blue-700 tabular-nums">
                ${totalLabor.toFixed(2)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#080d16] print:bg-gray-50 border border-white/[0.06]">
              <span className="text-[10px] text-slate-500 uppercase block">Parts Tax ({taxRatePct}%)</span>
              <span className="text-lg font-bold text-slate-300 print:text-gray-700 tabular-nums">
                ${tax.toFixed(2)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-amber-950/25 print:bg-amber-50 border border-amber-500/40">
              <span className="text-[10px] text-amber-300 print:text-amber-800 uppercase block font-bold">Total Estimate</span>
              <span className="text-lg font-bold text-amber-300 print:text-amber-900 tabular-nums">
                ${grandTotal.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

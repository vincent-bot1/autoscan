/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  DTCFault,
  DtcSeverity,
  DtcStatus,
  DtcSystemType,
  DtcUrgency,
  EmissionsReadinessSummary,
  ReadinessMonitor,
} from '../types/obd';

export interface DtcDictionaryEntry {
  description: string;
  category: string;
  severity: DtcSeverity;
  urgency?: DtcUrgency;
  possibleCauses?: string[];
  symptoms?: string[];
  estRepairDifficulty?: 'Easy' | 'Moderate' | 'Advanced';
}

/**
 * Expanded SAE Standard Generic & Common OEM Diagnostic Trouble Code Dictionary
 * Covers Powertrain (P0xxx/P2xxx/P0Axx), Chassis (C0xxx), Body (B0xxx/B1xxx), and Network (U0xxx).
 */
export const SAE_DTC_DATABASE: Record<string, DtcDictionaryEntry> = {
  // --- Fuel & Air Metering / Induction / VVT ---
  'P0010': { description: 'Intake Camshaft Position Actuator Circuit (Bank 1)', category: 'Variable Valve Timing', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Faulty VVT oil control solenoid', 'Dirty engine oil sludging actuator', 'Open/shorted solenoid wiring'], symptoms: ['Rough idle', 'Delayed throttle response', 'Reduced fuel economy'], estRepairDifficulty: 'Moderate' },
  'P0011': { description: 'Intake Camshaft Position Timing Over-Advanced (Bank 1)', category: 'Variable Valve Timing', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Low or contaminated engine oil', 'Stuck VVT actuator', 'Stretched timing chain'], symptoms: ['Hard starting', 'Metallic rattle at cold start', 'Stalling at idle'], estRepairDifficulty: 'Moderate' },
  'P0012': { description: 'Intake Camshaft Position Timing Over-Retarded (Bank 1)', category: 'Variable Valve Timing', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Blocked oil passage to cam phaser', 'Failing VVT solenoid', 'Slipped timing chain'], symptoms: ['Poor acceleration', 'Rough idle', 'Lowered MPG'], estRepairDifficulty: 'Moderate' },
  'P0014': { description: 'Exhaust Camshaft Position Timing Over-Advanced (Bank 1)', category: 'Variable Valve Timing', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Stuck exhaust VVT solenoid', 'Low oil pressure', 'Phaser wear'], symptoms: ['Check engine light', 'Sluggish mid-range torque'], estRepairDifficulty: 'Moderate' },
  'P0016': { description: 'Crankshaft Position - Camshaft Position Correlation (Bank 1 Sensor A)', category: 'Timing & Synchronization', severity: 'Severe', urgency: 'Stop Driving', possibleCauses: ['Jumped timing belt/chain', 'Failed timing tensioner', 'Damaged reluctor wheel'], symptoms: ['Extended cranking', 'Rattling from timing cover', 'Loss of power'], estRepairDifficulty: 'Advanced' },
  'P0017': { description: 'Crankshaft Position - Camshaft Position Correlation (Bank 1 Sensor B)', category: 'Timing & Synchronization', severity: 'Severe', urgency: 'Stop Driving', possibleCauses: ['Stretched timing chain', 'Faulty cam/crank sensor', 'Exhaust cam phaser failure'], symptoms: ['No-start condition', 'Rough running', 'Timing rattle'], estRepairDifficulty: 'Advanced' },
  'P0030': { description: 'HO2S Heater Control Circuit (Bank 1 Sensor 1)', category: 'Exhaust & Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Blown O2 heater fuse', 'Open heater element inside upstream O2 sensor', 'Damaged harness near exhaust'], symptoms: ['Slightly higher cold-start emissions', 'Slow closed-loop entry'], estRepairDifficulty: 'Easy' },
  'P0036': { description: 'HO2S Heater Control Circuit (Bank 1 Sensor 2)', category: 'Exhaust & Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Failed downstream O2 heater element', 'Corroded underbody connector'], symptoms: ['Check engine light without drivability loss'], estRepairDifficulty: 'Easy' },
  'P0087': { description: 'Fuel Rail / System Pressure Too Low', category: 'Fuel Delivery', severity: 'Severe', urgency: 'Stop Driving', possibleCauses: ['Failing high-pressure fuel pump', 'Clogged fuel filter', 'Leaking fuel pressure regulator'], symptoms: ['Limp mode', 'Engine dies under load', 'Long crank'], estRepairDifficulty: 'Moderate' },
  'P0088': { description: 'Fuel Rail / System Pressure Too High', category: 'Fuel Delivery', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty fuel rail pressure sensor', 'Stuck fuel metering valve', 'Blocked return line'], symptoms: ['Rich exhaust odor', 'Hard acceleration surging'], estRepairDifficulty: 'Moderate' },
  'P0100': { description: 'Mass or Volume Air Flow (MAF) Circuit Malfunction', category: 'Sensors / Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Unplugged MAF harness', 'Open 5V/12V feed', 'Failed MAF sensor'], symptoms: ['Rough idle', 'Stalling', 'Black smoke'], estRepairDifficulty: 'Easy' },
  'P0101': { description: 'Mass or Volume Air Flow (MAF) Circuit Range/Performance', category: 'Sensors / Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Contaminated hot-wire MAF element', 'Torn intake boot after MAF', 'Clogged air filter'], symptoms: ['Hesitation on acceleration', 'Elevated fuel trims', 'Erratic idle'], estRepairDifficulty: 'Easy' },
  'P0102': { description: 'Mass or Volume Air Flow (MAF) Circuit Low Input', category: 'Sensors / Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Open MAF signal wire', 'Short to ground', 'Failed MAF sensor'], symptoms: ['Engine stalls after start', 'Limp mode'], estRepairDifficulty: 'Easy' },
  'P0103': { description: 'Mass or Volume Air Flow (MAF) Circuit High Input', category: 'Sensors / Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Short to power on signal wire', 'Poor MAF ground', 'Failed sensor'], symptoms: ['Rich mixture', 'Black exhaust smoke'], estRepairDifficulty: 'Easy' },
  'P0106': { description: 'Manifold Absolute Pressure (MAP) Barometric Pressure Range/Performance', category: 'Sensors / Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Vacuum leak at intake', 'Clogged MAP port', 'Faulty MAP sensor'], symptoms: ['Surging idle', 'Poor fuel economy'], estRepairDifficulty: 'Easy' },
  'P0107': { description: 'Manifold Absolute Pressure (MAP) Circuit Low Input', category: 'Sensors / Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Short to ground in signal wire', 'Loss of 5V reference'], symptoms: ['Sluggish acceleration', 'Rough idle'], estRepairDifficulty: 'Easy' },
  'P0108': { description: 'Manifold Absolute Pressure (MAP) Circuit High Input', category: 'Sensors / Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Open ground circuit on MAP', 'Failed MAP sensor'], symptoms: ['Rich running', 'High fuel consumption'], estRepairDifficulty: 'Easy' },
  'P0113': { description: 'Intake Air Temperature (IAT) Sensor 1 Circuit High', category: 'Sensors / Metering', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Unplugged IAT connector', 'Broken thermistor wire', 'Faulty IAT sensor'], symptoms: ['Hard cold starts', 'Reduced MPG'], estRepairDifficulty: 'Easy' },
  'P0117': { description: 'Engine Coolant Temperature (ECT) Circuit Low Input', category: 'Cooling System', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Shorted coolant sensor', 'Grounded wiring harness'], symptoms: ['Radiator fans stuck on high', 'Erroneous hot temp gauge'], estRepairDifficulty: 'Easy' },
  'P0118': { description: 'Engine Coolant Temperature (ECT) Circuit High Input', category: 'Cooling System', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Unplugged or open ECT sensor', 'Corroded terminal'], symptoms: ['Hard cold start', 'Fans running constantly', 'Rich idle'], estRepairDifficulty: 'Easy' },
  'P0121': { description: 'Throttle/Pedal Position Sensor A Circuit Range/Performance', category: 'Throttle & Intake', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Carbon buildup in throttle body', 'Worn TPS wiper track', 'Corroded throttle connector'], symptoms: ['Reduced Engine Power warning', 'Unresponsive pedal'], estRepairDifficulty: 'Easy' },
  'P0128': { description: 'Coolant Thermostat (Coolant Temp Below Regulating Temp)', category: 'Cooling System', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Thermostat stuck partially open', 'Low coolant level', 'Drifting ECT sensor'], symptoms: ['Slow cabin heater warmup', 'Lower highway coolant temp', 'Higher fuel use'], estRepairDifficulty: 'Moderate' },
  'P0130': { description: 'O2 Sensor Circuit Malfunction (Bank 1 Sensor 1)', category: 'Exhaust & Emissions', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Aged upstream O2 sensor', 'Exhaust leak before sensor', 'Wiring melted on exhaust'], symptoms: ['Drops in MPG', 'Fluctuating fuel trims'], estRepairDifficulty: 'Easy' },
  'P0131': { description: 'O2 Sensor Circuit Low Voltage (Bank 1 Sensor 1)', category: 'Exhaust & Emissions', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Exhaust leak upstream', 'Silicone/coolant-poisoned O2 sensor', 'Persistent lean mixture'], symptoms: ['Poor acceleration', 'High positive STFT'], estRepairDifficulty: 'Easy' },
  'P0133': { description: 'O2 Sensor Circuit Slow Response (Bank 1 Sensor 1)', category: 'Exhaust & Emissions', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Sluggish aged O2 sensor element', 'Pre-sensor exhaust leak', 'Fuel contamination'], symptoms: ['Delayed throttle response', 'Increased emissions'], estRepairDifficulty: 'Easy' },
  'P0135': { description: 'O2 Sensor Heater Circuit Malfunction (Bank 1 Sensor 1)', category: 'Exhaust & Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Open O2 internal heater coil', 'Blown O2 heater fuse'], symptoms: ['Check engine light', 'Slight cold-start hesitation'], estRepairDifficulty: 'Easy' },
  'P0138': { description: 'O2 Sensor Circuit High Voltage (Bank 1 Sensor 2)', category: 'Exhaust & Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Short to power on signal wire', 'Failed downstream O2 sensor', 'Overly rich exhaust'], symptoms: ['Fuel economy drop', 'Failed emissions check'], estRepairDifficulty: 'Easy' },
  'P0141': { description: 'O2 Sensor Heater Circuit Malfunction (Bank 1 Sensor 2)', category: 'Exhaust & Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Open heater circuit in downstream O2', 'Road debris harness damage'], symptoms: ['MIL light only'], estRepairDifficulty: 'Easy' },
  'P0171': { description: 'System Too Lean (Bank 1)', category: 'Fuel & Air Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Vacuum leak (PCV hose, intake gasket)', 'Dirty MAF sensor', 'Weak fuel pump / low rail pressure'], symptoms: ['Rough idle', 'Hesitation on tip-in', 'STFT/LTFT > +15%'], estRepairDifficulty: 'Moderate' },
  'P0172': { description: 'System Too Rich (Bank 1)', category: 'Fuel & Air Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Leaking fuel injector', 'Stuck open EVAP purge valve', 'Faulty fuel pressure regulator'], symptoms: ['Strong gasoline odor', 'Black tailpipe soot', 'STFT/LTFT < -15%'], estRepairDifficulty: 'Moderate' },
  'P0174': { description: 'System Too Lean (Bank 2)', category: 'Fuel & Air Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Intake manifold vacuum leak (Bank 2)', 'Faulty MAF sensor', 'Exhaust leak before B2S1'], symptoms: ['Idle surge', 'High positive fuel trims'], estRepairDifficulty: 'Moderate' },
  'P0175': { description: 'System Too Rich (Bank 2)', category: 'Fuel & Air Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Leaking Bank 2 injector', 'High fuel pressure', 'Contaminated MAF'], symptoms: ['Spark plug fouling', 'Lower MPG'], estRepairDifficulty: 'Moderate' },
  'P0191': { description: 'Fuel Rail Pressure Sensor Circuit Range/Performance', category: 'Fuel Delivery', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Failing rail pressure sensor', 'Restricted fuel filter', 'Weak lift pump'], symptoms: ['Hard warm restarts', 'Stalling under acceleration'], estRepairDifficulty: 'Moderate' },
  'P0201': { description: 'Injector Circuit/Open - Cylinder 1', category: 'Fuel Delivery', severity: 'Severe', urgency: 'Stop Driving', possibleCauses: ['Open coil in Cyl 1 injector', 'Broken injector pigtail wire', 'ECM driver fault'], symptoms: ['Dead cylinder miss', 'Strong fuel/exhaust vibration'], estRepairDifficulty: 'Moderate' },
  'P0217': { description: 'Engine Coolant Over Temperature Condition', category: 'Cooling System', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Stuck closed thermostat', 'Coolant leak / burst hose', 'Failed radiator fan or water pump'], symptoms: ['Temp gauge in red', 'Steam from hood', 'Severe engine damage risk'], estRepairDifficulty: 'Moderate' },
  'P0234': { description: 'Turbocharger / Supercharger Overboost Condition', category: 'Forced Induction', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Stuck closed wastegate', 'Faulty boost control solenoid', 'Split vacuum reference line'], symptoms: ['Limp mode under wide-open throttle', 'Fuel cut surge'], estRepairDifficulty: 'Moderate' },
  'P0299': { description: 'Turbocharger / Supercharger Underboost', category: 'Forced Induction', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Torn intercooler charge pipe', 'Leaking diverter/blow-off valve', 'Worn turbo wastegate linkage'], symptoms: ['Noticeable loss of boost power', 'Hissing under acceleration'], estRepairDifficulty: 'Moderate' },

  // --- Ignition & Misfires ---
  'P0300': { description: 'Random/Multiple Cylinder Misfire Detected', category: 'Ignition / Misfire', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Worn spark plugs or coils', 'Large intake vacuum leak', 'Low fuel pressure or compression'], symptoms: ['Flashing MIL', 'Shaking idle', 'Severe loss of power'], estRepairDifficulty: 'Moderate' },
  'P0301': { description: 'Cylinder 1 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 1 ignition coil', 'Fouled Cyl 1 spark plug', 'Clogged Cyl 1 fuel injector'], symptoms: ['Rough idle', 'Exhaust popping', 'Hesitation'], estRepairDifficulty: 'Easy' },
  'P0302': { description: 'Cylinder 2 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 2 ignition coil', 'Worn Cyl 2 spark plug', 'Fuel injector imbalance'], symptoms: ['Engine vibration', 'Hesitation on load'], estRepairDifficulty: 'Easy' },
  'P0303': { description: 'Cylinder 3 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 3 ignition coil', 'Spark plug gap/cracked insulator', 'Low compression'], symptoms: ['Shudder under acceleration', 'Uneven exhaust pulse'], estRepairDifficulty: 'Easy' },
  'P0304': { description: 'Cylinder 4 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 4 coil pack', 'Oil fouling in plug well', 'Faulty injector'], symptoms: ['Rough idle', 'Power loss'], estRepairDifficulty: 'Easy' },
  'P0305': { description: 'Cylinder 5 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 5 coil', 'Worn spark plug', 'Intake runner leak'], symptoms: ['Idle stumble', 'Misfire under load'], estRepairDifficulty: 'Easy' },
  'P0306': { description: 'Cylinder 6 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 6 coil', 'Fouled spark plug', 'Injector/compression issue'], symptoms: ['Rough idle', 'Exhaust vibration'], estRepairDifficulty: 'Easy' },
  'P0307': { description: 'Cylinder 7 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 7 coil', 'Fouled spark plug', 'Fuel injector'], symptoms: ['V8 shudder', 'MIL illumination'], estRepairDifficulty: 'Easy' },
  'P0308': { description: 'Cylinder 8 Misfire Detected', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty Cyl 8 coil', 'Fouled spark plug', 'Fuel injector'], symptoms: ['V8 shudder', 'Hesitation'], estRepairDifficulty: 'Easy' },
  'P0325': { description: 'Knock Sensor 1 Circuit (Bank 1)', category: 'Ignition / Timing', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Failed piezoelectric knock sensor', 'Rodent-chewed sensor harness', 'Loose sensor bolt'], symptoms: ['Retarded timing (sluggish acceleration)', 'Pinging under load'], estRepairDifficulty: 'Moderate' },
  'P0335': { description: 'Crankshaft Position Sensor A Circuit', category: 'Timing & Synchronization', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Failed crank sensor', 'Damaged reluctor ring', 'Intermittent thermal cutout'], symptoms: ['Engine dies while driving', 'Crank no-start', 'Tachometer drops to 0'], estRepairDifficulty: 'Moderate' },
  'P0340': { description: 'Camshaft Position Sensor A Circuit (Bank 1)', category: 'Timing & Synchronization', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty camshaft hall/VR sensor', 'Corroded 3-pin connector', 'Timing belt misalignment'], symptoms: ['Extended cranking', 'Stalling', 'Limp mode'], estRepairDifficulty: 'Easy' },
  'P0351': { description: 'Ignition Coil A Primary/Secondary Circuit', category: 'Ignition / Misfire', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Open primary winding in Coil A', 'Loose coil harness clip', 'Faulty ECU ignition driver'], symptoms: ['Dead cylinder misfire', 'Immediate MIL'], estRepairDifficulty: 'Easy' },

  // --- Emissions, EGR, Catalyst & EVAP ---
  'P0401': { description: 'Exhaust Gas Recirculation (EGR) Flow Insufficient', category: 'Exhaust & Emissions', severity: 'Moderate', urgency: 'Safe to Drive', possibleCauses: ['Carbon-clogged EGR passages', 'Stuck EGR valve', 'Faulty DPFE / MAP feedback'], symptoms: ['Spark knock under light throttle', 'High NOx emissions'], estRepairDifficulty: 'Moderate' },
  'P0410': { description: 'Secondary Air Injection System Malfunction', category: 'Exhaust & Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Failed secondary air pump', 'Moisture-seized check valve', 'Blown relay'], symptoms: ['Check engine light during cold start'], estRepairDifficulty: 'Moderate' },
  'P0420': { description: 'Catalyst System Efficiency Below Threshold (Bank 1)', category: 'Exhaust & Emissions', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Degraded catalytic converter substrate', 'Exhaust leak between O2 sensors', 'Failing downstream O2 sensor'], symptoms: ['Fails emissions test', 'Sulfur exhaust smell if plugged'], estRepairDifficulty: 'Advanced' },
  'P0430': { description: 'Catalyst System Efficiency Below Threshold (Bank 2)', category: 'Exhaust & Emissions', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Degraded Bank 2 catalytic converter', 'Pre-cat exhaust flange leak', 'Faulty B2S2 O2 sensor'], symptoms: ['Emissions test failure', 'Check engine light'], estRepairDifficulty: 'Advanced' },
  'P0440': { description: 'Evaporative Emission (EVAP) Control System Malfunction', category: 'Evaporative Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Loose or cracked gas cap', 'Stuck EVAP vent solenoid', 'Cracked vapor hose'], symptoms: ['Fuel vapor odor', 'MIL illuminated'], estRepairDifficulty: 'Easy' },
  'P0441': { description: 'Evaporative Emission System Incorrect Purge Flow', category: 'Evaporative Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Stuck purge solenoid valve', 'Blocked EVAP vacuum line'], symptoms: ['Hard start right after refueling'], estRepairDifficulty: 'Easy' },
  'P0442': { description: 'Evaporative Emission System Leak Detected (Small Leak)', category: 'Evaporative Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Dry-rotted gas cap seal', 'Pin-hole crack in EVAP hose', 'Rusty filler neck'], symptoms: ['Check engine light', 'Rare fuel smell'], estRepairDifficulty: 'Easy' },
  'P0446': { description: 'Evaporative Emission System Vent Control Circuit', category: 'Evaporative Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Spider/dust clog in EVAP vent valve', 'Open vent solenoid coil'], symptoms: ['Fuel pump nozzle clicks off prematurely at pump'], estRepairDifficulty: 'Easy' },
  'P0455': { description: 'Evaporative Emission System Leak Detected (Large Leak)', category: 'Evaporative Emissions', severity: 'Moderate', urgency: 'Safe to Drive', possibleCauses: ['Missing or unlatched gas cap', 'Disconnected EVAP canister line'], symptoms: ['Strong gas odor around rear wheel', 'MIL on'], estRepairDifficulty: 'Easy' },
  'P0456': { description: 'Evaporative Emission System Leak Detected (Very Small Leak)', category: 'Evaporative Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Weak fuel cap O-ring', 'Micro-fissure in charcoal canister'], symptoms: ['MIL illuminated without drivability effects'], estRepairDifficulty: 'Easy' },

  // --- Speed, Idle, Charging & Cooling Fan ---
  'P0500': { description: 'Vehicle Speed Sensor (VSS) Malfunction', category: 'Speed & Idle Control', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Failed transmission output speed sensor', 'ABS wheel speed sensor fault', 'Broken sensor wire'], symptoms: ['Speedometer reads 0', 'Harsh shifting', 'ABS/TCS lights on'], estRepairDifficulty: 'Moderate' },
  'P0505': { description: 'Idle Air Control (IAC) System Malfunction', category: 'Speed & Idle Control', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Carbon-fouled throttle plate / IAC valve', 'Post-throttle vacuum leak'], symptoms: ['High or hunting idle', 'Stalling when stopping'], estRepairDifficulty: 'Easy' },
  'P0507': { description: 'Idle Air Control System RPM Higher Than Expected', category: 'Speed & Idle Control', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Large vacuum leak after throttle body', 'Throttle body needs relearn/cleaning'], symptoms: ['Idle sticks above 1,100 RPM'], estRepairDifficulty: 'Easy' },
  'P0562': { description: 'System Voltage Low', category: 'Electrical & Charging', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Weak or failing alternator', 'Corroded battery terminals', 'Failing 12V battery cell'], symptoms: ['Dimming lights', 'Multiple random U-codes', 'Slow cranking'], estRepairDifficulty: 'Easy' },
  'P0563': { description: 'System Voltage High', category: 'Electrical & Charging', severity: 'Severe', urgency: 'Stop Driving', possibleCauses: ['Failed alternator voltage regulator', 'Faulty battery temperature sensor'], symptoms: ['Bulbs burning out', 'Boiling battery smell', 'ECU over-voltage shutdown'], estRepairDifficulty: 'Moderate' },
  'P0606': { description: 'ECM/PCM Internal Processor Fault', category: 'Control Module', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Internal ECU microprocessor error', 'Severe power/ground spike', 'Water intrusion in ECU'], symptoms: ['No-start or sudden shutdown', 'Limp home mode'], estRepairDifficulty: 'Advanced' },

  // --- Transmission (P07xx) ---
  'P0700': { description: 'Transmission Control System (MIL Request)', category: 'Transmission', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Stored TCM transmission fault', 'Low/burnt ATF fluid', 'Shift solenoid electrical issue'], symptoms: ['Check engine light + flashing OD/gear indicator', 'Limp gear lock'], estRepairDifficulty: 'Advanced' },
  'P0705': { description: 'Transmission Range Sensor Circuit Malfunction (PRNDL)', category: 'Transmission', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Misaligned neutral safety switch', 'Water inside range sensor'], symptoms: ['Won’t crank in Park', 'Wrong gear indicator on dash'], estRepairDifficulty: 'Moderate' },
  'P0715': { description: 'Input / Turbine Speed Sensor A Circuit', category: 'Transmission', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Failed turbine speed sensor', 'Metal shavings on magnetic pickup'], symptoms: ['Erratic shift points', 'Torque converter clutch lockup lost'], estRepairDifficulty: 'Moderate' },
  'P0720': { description: 'Output Speed Sensor Circuit Malfunction', category: 'Transmission', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Failed output shaft sensor', 'Damaged harness near driveshaft'], symptoms: ['Delayed shifts', 'No speedometer reading'], estRepairDifficulty: 'Moderate' },
  'P0730': { description: 'Incorrect Gear Ratio', category: 'Transmission', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Low transmission fluid pressure', 'Worn internal clutch packs', 'Failed shift solenoid'], symptoms: ['Transmission slipping / flaring RPM', 'Harsh engagement'], estRepairDifficulty: 'Advanced' },
  'P0741': { description: 'Torque Converter Clutch (TCC) Solenoid Performance / Stuck Off', category: 'Transmission', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Failed TCC lockup solenoid', 'Worn TCC valve bore', 'Overheated ATF'], symptoms: ['Higher highway RPMs', 'Reduced highway fuel economy'], estRepairDifficulty: 'Advanced' },
  'P0750': { description: 'Shift Solenoid A Malfunction', category: 'Transmission', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Open/shorted Shift Solenoid A', 'Debris in valve body', 'Internal transmission harness fault'], symptoms: ['Transmission stuck in 2nd or 3rd gear'], estRepairDifficulty: 'Advanced' },

  // --- Modern Gasoline / Hybrid / Manufacturer Generic (P2xxx / P0Axx) ---
  'P0A7F': { description: 'Hybrid Battery Pack Deterioration', category: 'Hybrid / High Voltage', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Aged NiMH/Li-Ion cell block imbalance', 'Clogged HV battery cooling fan'], symptoms: ['Gas engine runs constantly', 'Sharp MPG drop', 'HV cooling fan loud'], estRepairDifficulty: 'Advanced' },
  'P0A80': { description: 'Replace Hybrid Battery Pack', category: 'Hybrid / High Voltage', severity: 'Critical', urgency: 'Service Soon', possibleCauses: ['Failed hybrid battery modules (>1.2V delta)', 'Corroded HV busbars'], symptoms: ['Red Triangle / Hybrid Warning', 'Limiting electric assist'], estRepairDifficulty: 'Advanced' },
  'P2002': { description: 'Diesel Particulate Filter (DPF) Efficiency Below Threshold (Bank 1)', category: 'Diesel Emissions', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Cracked DPF core', 'Short-trip soot clogging preventing regeneration', 'Failed differential pressure sensor'], symptoms: ['Black soot in tailpipe', 'Frequent regen attempts', 'Limp mode'], estRepairDifficulty: 'Advanced' },
  'P2096': { description: 'Post Catalyst Fuel Trim System Too Lean (Bank 1)', category: 'Exhaust & Emissions', severity: 'Moderate', urgency: 'Safe to Drive', possibleCauses: ['Pin-hole exhaust leak before downstream O2', 'Biased rear O2 sensor'], symptoms: ['MIL light', 'No major power loss'], estRepairDifficulty: 'Moderate' },
  'P2101': { description: 'Throttle Actuator Control Motor Circuit Range/Performance', category: 'Throttle & Intake', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Carbon-jammed electronic throttle plate', 'Stripped plastic throttle gear', 'Low battery voltage'], symptoms: ['Limp mode (engine capped at 1500 RPM)', 'Unresponsive accelerator'], estRepairDifficulty: 'Moderate' },
  'P2135': { description: 'Throttle/Pedal Position Sensor/Switch A/B Voltage Correlation', category: 'Throttle & Intake', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Faulty electronic throttle body', 'Corroded pedal/TB connector', 'Moisture in wiring'], symptoms: ['Sudden Reduced Power mode', 'Limp idle'], estRepairDifficulty: 'Easy' },
  'P2187': { description: 'System Too Lean at Idle (Bank 1)', category: 'Fuel & Air Metering', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Torn PCV diaphragm', 'Vacuum leak at brake booster/intake hose', 'Cracked dipstick seal'], symptoms: ['Whistling engine sound at idle', 'Rough idle that smooths out at highway speed'], estRepairDifficulty: 'Moderate' },
  'P2195': { description: 'O2 Sensor Signal Biased/Stuck Lean (Bank 1 Sensor 1)', category: 'Exhaust & Emissions', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Failed AFR/wideband O2 sensor', 'Significant vacuum leak', 'Low fuel pressure'], symptoms: ['Rich exhaust smell as ECU over-fuels', 'Surge'], estRepairDifficulty: 'Easy' },
  'P2270': { description: 'O2 Sensor Signal Biased/Stuck Lean (Bank 1 Sensor 2)', category: 'Exhaust & Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Exhaust flange leak after catalyst', 'Faulty downstream O2 sensor'], symptoms: ['Check engine light only'], estRepairDifficulty: 'Easy' },
  'P2422': { description: 'Evaporative Emission System Vent Valve Stuck Closed', category: 'Evaporative Emissions', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Clogged EVAP charcoal canister vent', 'Seized vent solenoid'], symptoms: ['Gas pump keeps clicking off every second when filling'], estRepairDifficulty: 'Easy' },
  'P2610': { description: 'ECM/PCM Engine Off Timer Performance', category: 'Control Module', severity: 'Low', urgency: 'Safe to Drive', possibleCauses: ['Weak 12V battery losing keep-alive memory', 'ECM internal clock error'], symptoms: ['EVAP monitor refuses to complete'], estRepairDifficulty: 'Advanced' },

  // --- Chassis Codes (ABS, ESC, EPAS) ---
  'C0035': { description: 'Left Front Wheel Speed Sensor Circuit Malfunction', category: 'ABS / Traction Control', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Broken wheel speed sensor wire', 'Iron debris on tone ring', 'Failed hub bearing magnetic encoder'], symptoms: ['ABS & Traction Control lights', 'ABS disables on braking'], estRepairDifficulty: 'Easy' },
  'C0040': { description: 'Right Front Wheel Speed Sensor Circuit Malfunction', category: 'ABS / Traction Control', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Damaged RF ABS harness', 'Failed wheel bearing hub', 'Contaminated sensor tip'], symptoms: ['ABS warning light', 'False ABS activation at low speed'], estRepairDifficulty: 'Easy' },
  'C0045': { description: 'Left Rear Wheel Speed Sensor Circuit Malfunction', category: 'ABS / Traction Control', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Rear axle sensor corrosion', 'Broken wire over suspension arm'], symptoms: ['ABS/ESC lights', 'Cruise control disabled'], estRepairDifficulty: 'Easy' },
  'C0050': { description: 'Right Rear Wheel Speed Sensor Circuit Malfunction', category: 'ABS / Traction Control', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Faulty RR speed sensor', 'Damaged reluctor ring'], symptoms: ['ABS/Traction warning', 'Hill-start assist unavailable'], estRepairDifficulty: 'Easy' },
  'C0110': { description: 'ABS Pump Motor Circuit Malfunction', category: 'Braking / Stability', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Blown ABS maxi-fuse', 'Seized ABS hydraulic pump motor', 'Internal EBCM solder crack'], symptoms: ['ABS & Brake lights on', 'No anti-lock braking'], estRepairDifficulty: 'Advanced' },
  'C0244': { description: 'Engine Torque Request Signal Malfunction', category: 'Stability Control', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Stored ECM misfire forcing traction control disable', 'CAN bus drop between ABS & ECM'], symptoms: ['Traction Off light + Check Engine Light together'], estRepairDifficulty: 'Moderate' },
  'C1201': { description: 'Engine Control System Malfunction (ABS VSC Disabled)', category: 'Braking / Stability', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Secondary code triggered whenever ECM logs a P-code'], symptoms: ['VSC / Trac Off illuminated alongside Check Engine'], estRepairDifficulty: 'Easy' },

  // --- Body Codes (Airbags, Electrical, TPMS) ---
  'B0001': { description: 'Driver Frontal Stage 1 Deployment Control', category: 'Airbag / Restraints', severity: 'Critical', urgency: 'Service Soon', possibleCauses: ['Broken steering wheel clockspring ribbon', 'Loose yellow SRS connector under column'], symptoms: ['SRS Airbag warning light', 'Driver airbag may not deploy'], estRepairDifficulty: 'Advanced' },
  'B0028': { description: 'Right Side Airbag Deployment Loop Circuit', category: 'Airbag / Restraints', severity: 'Critical', urgency: 'Service Soon', possibleCauses: ['Unplugged/chafed seat airbag harness under passenger seat'], symptoms: ['Airbag warning light'], estRepairDifficulty: 'Moderate' },
  'B1000': { description: 'ECU Malfunction / Hardware Fault', category: 'Body Control Module', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Internal BCM/SRS memory fault', 'Low voltage corruption'], symptoms: ['Interior lights/locks malfunction', 'SRS light'], estRepairDifficulty: 'Advanced' },
  'B1318': { description: 'Battery Voltage Low', category: 'Electrical System', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Discharged 12V battery', 'Poor alternator charging', 'Corroded ground strap'], symptoms: ['Slow crank', 'Body modules resetting'], estRepairDifficulty: 'Easy' },

  // --- Network / CAN Bus Codes ---
  'U0100': { description: 'Lost Communication With Engine Control Module (ECM/PCM)', category: 'CAN Bus Communication', severity: 'Critical', urgency: 'Stop Driving', possibleCauses: ['Blown ECM main relay/fuse', 'Broken CAN-High/CAN-Low twisted pair', 'Weak 12V power to ECM'], symptoms: ['Crank no-start', 'Dashboard gauges drop to zero', 'Multiple U-codes'], estRepairDifficulty: 'Advanced' },
  'U0101': { description: 'Lost Communication With Transmission Control Module (TCM)', category: 'CAN Bus Communication', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['TCM power/ground failure', 'Corroded CAN bus junction connector'], symptoms: ['Gear indicator shows dashes', 'Limp gear'], estRepairDifficulty: 'Advanced' },
  'U0121': { description: 'Lost Communication With Anti-Lock Brake System (ABS) Control Module', category: 'CAN Bus Communication', severity: 'Severe', urgency: 'Service Soon', possibleCauses: ['Blown ABS module fuse', 'Corroded ABS connector', 'Terminating resistor fault'], symptoms: ['ABS/Brake lights', 'Speedometer drops out'], estRepairDifficulty: 'Advanced' },
  'U0140': { description: 'Lost Communication With Body Control Module (BCM)', category: 'CAN Bus Communication', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Water intrusion in cabin junction box', 'Disconnected BCM CAN bus splice'], symptoms: ['Power locks/windows dead', 'Security light flashing'], estRepairDifficulty: 'Advanced' },
  'U0155': { description: 'Lost Communication With Instrument Panel Cluster (IPC)', category: 'CAN Bus Communication', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['Faulty cluster power feed', 'CAN bus wiring issue behind dash'], symptoms: ['Blank gauges', 'No warning chimes'], estRepairDifficulty: 'Advanced' },
  'U0401': { description: 'Invalid Data Received From Engine Control Module', category: 'CAN Bus Data Integrity', severity: 'Moderate', urgency: 'Service Soon', possibleCauses: ['ECM fault causing implausible torque/RPM data', 'Aftermarket tune conflict'], symptoms: ['Traction/ABS disabled', 'Transmission limp'], estRepairDifficulty: 'Moderate' },
};

export function lookupDtcInfo(code: string): DtcDictionaryEntry {
  const norm = code.trim().toUpperCase();
  const known = SAE_DTC_DATABASE[norm];
  if (known) return known;

  const sysLetter = (norm[0] as DtcSystemType) || 'P';
  const systemName =
    sysLetter === 'P' ? 'Powertrain' :
    sysLetter === 'C' ? 'Chassis' :
    sysLetter === 'B' ? 'Body' : 'Network';

  return {
    description: `${norm[1] === '1' ? 'Manufacturer-Specific' : 'Generic'} ${systemName} Trouble Code (${norm})`,
    category: `${systemName} Subsystem`,
    severity: sysLetter === 'U' || sysLetter === 'B' ? 'Moderate' : 'Moderate',
    urgency: 'Service Soon',
    possibleCauses: ['Wiring harness or connector fault', 'Component sensor signal out of specification', 'Sub-system mechanical or vacuum issue'],
    symptoms: ['MIL or warning indicator illuminated'],
    estRepairDifficulty: 'Moderate',
  };
}

/**
 * Bitmask system letter mapping
 * Byte 1 bits [7:6]:
 * 00 -> P (Powertrain)
 * 01 -> C (Chassis)
 * 10 -> B (Body)
 * 11 -> U (Network)
 */
export const SYSTEM_MAP: Record<number, { type: DtcSystemType; name: string }> = {
  0: { type: 'P', name: 'Powertrain' },
  1: { type: 'C', name: 'Chassis' },
  2: { type: 'B', name: 'Body' },
  3: { type: 'U', name: 'Network' },
};

/**
 * Decodes a single 2-byte pair into a standard 5-character DTC string.
 */
export function decodeTwoByteDtc(byte1: number, byte2: number): string | null {
  if (byte1 === 0 && byte2 === 0) {
    return null;
  }

  const systemBits = (byte1 >> 6) & 0x03;
  const systemChar = SYSTEM_MAP[systemBits]?.type || 'P';
  const digit1 = (byte1 >> 4) & 0x03;
  const digit2 = (byte1 & 0x0f).toString(16).toUpperCase();
  const digit3 = ((byte2 >> 4) & 0x0f).toString(16).toUpperCase();
  const digit4 = (byte2 & 0x0f).toString(16).toUpperCase();

  return `${systemChar}${digit1}${digit2}${digit3}${digit4}`;
}

/**
 * Sanitizes raw ELM327 response strings by stripping ISO-TP frame indexes ("0:", "1:", "2:"),
 * spaces, prompt characters (>), carriage returns, and status noise.
 */
export function sanitizeElmResponse(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/>/g, '')
    .replace(/\b[0-9A-F]:/gi, '') // Strip ISO-TP multi-frame line prefixes (e.g. "0:", "1:")
    .replace(/SEARCHING\.\.\./gi, '')
    .replace(/UNABLE TO CONNECT/gi, '')
    .replace(/BUS INIT\.\.\./gi, '')
    .replace(/NO DATA/gi, '')
    .replace(/STOPPED/gi, '')
    .replace(/[\r\n\t\s]+/g, '')
    .trim()
    .toUpperCase();
}

/**
 * Parses raw hex bytes from OBD-II Mode 03 (43...), Mode 07 (47...), or Mode 0A (4A...)
 */
export function parseDtcResponse(rawResponse: string, status: DtcStatus = 'active'): DTCFault[] {
  const sanitized = sanitizeElmResponse(rawResponse);
  if (!sanitized || sanitized.includes('NODATA')) {
    return [];
  }

  const targetHeader = status === 'pending' ? '47' : status === 'permanent' ? '4A' : '43';
  let hexPayload = sanitized;

  const headerIndex = hexPayload.indexOf(targetHeader);
  if (headerIndex !== -1) {
    hexPayload = hexPayload.substring(headerIndex);
  }

  const bytes: number[] = [];
  for (let i = 0; i < hexPayload.length - 1; i += 2) {
    const hex = hexPayload.substr(i, 2);
    if (/^[0-9A-F]{2}$/.test(hex)) {
      bytes.push(parseInt(hex, 16));
    }
  }

  if (bytes.length < 1) {
    return [];
  }

  if (bytes[0] === 0x43 || bytes[0] === 0x47 || bytes[0] === 0x4A) {
    bytes.shift();
  }

  // Drop optional ISO 15765-4 DTC count byte
  if (bytes.length % 2 !== 0) {
    bytes.shift();
  }

  const results: DTCFault[] = [];
  const seenCodes = new Set<string>();

  for (let i = 0; i < bytes.length - 1; i += 2) {
    const b1 = bytes[i];
    const b2 = bytes[i + 1];

    const code = decodeTwoByteDtc(b1, b2);
    if (code && !seenCodes.has(code)) {
      seenCodes.add(code);
      const info = lookupDtcInfo(code);
      const systemLetter = code[0] as DtcSystemType;
      const systemName =
        systemLetter === 'P' ? 'Powertrain' :
        systemLetter === 'C' ? 'Chassis' :
        systemLetter === 'B' ? 'Body' : 'Network';

      results.push({
        code,
        system: systemLetter,
        systemName,
        status,
        description: info.description,
        severity: info.severity,
        category: info.category,
        urgency: info.urgency,
        possibleCauses: info.possibleCauses,
        symptoms: info.symptoms,
        estRepairDifficulty: info.estRepairDifficulty,
      });
    }
  }

  return results;
}

/**
 * Decodes SAE J1979 Mode 01 PID 01 (41 01 AA BB CC DD) bytes A, B, C, D
 * into real continuous & non-continuous Emissions I/M Readiness monitors.
 *
 * SAE J1979 bit rules:
 * - Byte A bit 7: MIL active (1 = ON, 0 = OFF), bits 6..0 = DTC count
 * - Byte B:
 *   - Bit 3: 0 = Spark Ignition (Gasoline/Hybrid), 1 = Compression Ignition (Diesel)
 *   - Bits 2..0: Continuous monitors supported (Misfire=0, Fuel=1, Components=2)
 *   - Bits 6..4: Continuous monitors INCOMPLETE flag (0 = Complete/Ready, 1 = Incomplete!)
 * - Byte C: Non-continuous monitors SUPPORTED (bit=1 means supported)
 * - Byte D: Non-continuous monitors INCOMPLETE (bit=0 means Complete/Ready, bit=1 means Incomplete!)
 */
export function parseReadinessMonitors(rawResponse: string, permanentDtcCount: number = 0): EmissionsReadinessSummary {
  const clean = sanitizeElmResponse(rawResponse);
  const idx = clean.indexOf('4101');
  const hexPayload = idx !== -1 ? clean.substring(idx + 4) : '';

  const bytes: number[] = [];
  for (let i = 0; i < hexPayload.length - 1 && bytes.length < 4; i += 2) {
    const pair = hexPayload.substr(i, 2);
    if (/^[0-9A-F]{2}$/.test(pair)) {
      bytes.push(parseInt(pair, 16));
    }
  }

  const byteA = bytes[0] ?? 0x00;
  const byteB = bytes[1] ?? 0x07;
  const byteC = bytes[2] ?? 0x65;
  const byteD = bytes[3] ?? 0x00;

  const milActive = (byteA & 0x80) !== 0;
  const dtcCount = byteA & 0x7f;
  const isDiesel = (byteB & 0x08) !== 0;

  // Continuous monitors (Byte B)
  const continuousDefs = [
    { id: 'misfire', name: 'Misfire Monitor', supBit: 0, incBit: 4 },
    { id: 'fuel', name: 'Fuel System', supBit: 1, incBit: 5 },
    { id: 'components', name: 'Comprehensive Components', supBit: 2, incBit: 6 },
  ];

  const monitors: ReadinessMonitor[] = continuousDefs.map(def => {
    const supported = (byteB & (1 << def.supBit)) !== 0;
    const incomplete = (byteB & (1 << def.incBit)) !== 0;
    return {
      id: def.id,
      name: def.name,
      type: 'Continuous',
      supported,
      ready: supported ? !incomplete : true,
    };
  });

  // Non-continuous monitors (Byte C supported, Byte D incomplete — 0 means READY)
  const sparkDefs = [
    { id: 'catalyst', name: 'Catalyst Monitor', bit: 0 },
    { id: 'heated_catalyst', name: 'Heated Catalyst', bit: 1 },
    { id: 'evap', name: 'EVAP System', bit: 2 },
    { id: 'secondary_air', name: 'Secondary Air Injection', bit: 3 },
    { id: 'ac_refrigerant', name: 'A/C Refrigerant', bit: 4 },
    { id: 'o2_sensor', name: 'O2 Oxygen Sensor', bit: 5 },
    { id: 'o2_heater', name: 'O2 Sensor Heater', bit: 6 },
    { id: 'egr_vvt', name: 'EGR / VVT System', bit: 7 },
  ];

  const dieselDefs = [
    { id: 'nmhc_cat', name: 'NMHC Catalyst', bit: 0 },
    { id: 'nox_scr', name: 'NOx / SCR Aftertreatment', bit: 1 },
    { id: 'boost_pressure', name: 'Boost Pressure Control', bit: 3 },
    { id: 'exhaust_gas_sensor', name: 'Exhaust Gas Sensor', bit: 5 },
    { id: 'pm_filter', name: 'PM / DPF Filter Monitor', bit: 6 },
    { id: 'egr_vvt', name: 'EGR / VVT System', bit: 7 },
  ];

  const nonContDefs = isDiesel ? dieselDefs : sparkDefs;
  for (const def of nonContDefs) {
    const supported = (byteC & (1 << def.bit)) !== 0;
    const incomplete = (byteD & (1 << def.bit)) !== 0;
    monitors.push({
      id: def.id,
      name: def.name,
      type: 'Non-Continuous',
      supported,
      ready: supported ? !incomplete : false,
    });
  }

  const supportedMonitors = monitors.filter(m => m.supported);
  const readyCount = supportedMonitors.filter(m => m.ready).length;
  const incompleteCount = supportedMonitors.length - readyCount;

  let emissionsVerdict: 'PASS' | 'NOT READY' | 'FAIL' = 'PASS';
  let verdictReason = `All ${supportedMonitors.length} supported EPA monitors complete and MIL is OFF.`;

  if (milActive || dtcCount > 0 || permanentDtcCount > 0) {
    emissionsVerdict = 'FAIL';
    verdictReason = milActive || dtcCount > 0
      ? `Check Engine Light (MIL) is commanded ON with ${dtcCount} stored code(s).`
      : `Permanent Mode 0A code(s) present (${permanentDtcCount}) — smog check fails until drive-cycle self-verified.`;
  } else if (incompleteCount > 0) {
    emissionsVerdict = 'NOT READY';
    verdictReason = `${incompleteCount} supported readiness monitor(s) incomplete. Complete a drive cycle before smog inspection.`;
  }

  return {
    milActive,
    dtcCount,
    ignitionType: isDiesel ? 'Compression Ignition' : 'Spark Ignition',
    monitors,
    supportedCount: supportedMonitors.length,
    readyCount,
    incompleteCount,
    emissionsVerdict,
    verdictReason,
    rawHex: clean,
    capturedAt: new Date().toISOString(),
  };
}

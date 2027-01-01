/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Hardware Transport Helpers for Real Web Bluetooth (BLE) & Web Serial (USB) ELM327 Adapters.
 * Supports common ELM327 BLE GATT services (0xFFF0, 0xFFE0, Nordic UART 6E400001)
 * and USB serial dongles (FTDI, CH340, CP210x, PL2303).
 */

const ELM_BLE_SERVICES = [
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service
  '000018f0-0000-1000-8000-00805f9b34fb', // Vgate / Veepeak BLE
];

const ELM_BLE_WRITE_CHARS = [
  '0000fff2-0000-1000-8000-00805f9b34fb',
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  '00002af1-0000-1000-8000-00805f9b34fb',
];

const ELM_BLE_NOTIFY_CHARS = [
  '0000fff1-0000-1000-8000-00805f9b34fb',
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
  '00002af0-0000-1000-8000-00805f9b34fb',
];

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof (navigator as unknown as { bluetooth?: { requestDevice?: unknown } }).bluetooth?.requestDevice === 'function'
  );
}

export function isWebSerialSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof (navigator as unknown as { serial?: { requestPort?: unknown } }).serial?.requestPort === 'function'
  );
}

interface BleCharacteristicLike {
  uuid: string;
  properties: { write?: boolean; writeWithoutResponse?: boolean; notify?: boolean; indicate?: boolean };
  writeValue?: (data: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
  startNotifications: () => Promise<BleCharacteristicLike>;
  addEventListener: (type: string, listener: (event: { target?: { value?: DataView } }) => void) => void;
  removeEventListener: (type: string, listener: (event: { target?: { value?: DataView } }) => void) => void;
}

interface BleServiceLike {
  getCharacteristic: (uuid: string) => Promise<BleCharacteristicLike>;
  getCharacteristics: () => Promise<BleCharacteristicLike[]>;
}

interface BleServerLike {
  connected: boolean;
  connect: () => Promise<BleServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<BleServiceLike>;
}

interface BleDeviceLike {
  name?: string;
  gatt?: BleServerLike;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export class ElmBleTransport {
  private device: BleDeviceLike | null = null;
  private writeChar: BleCharacteristicLike | null = null;
  private notifyChar: BleCharacteristicLike | null = null;
  private onChunk: ((chunk: string) => void) | null = null;
  private boundDisconnectHandler: (() => void) | null = null;
  private decoder = new TextDecoder('ascii');
  private encoder = new TextEncoder();
  private boundNotifyHandler = (event: { target?: { value?: DataView } }) => {
    const view = event?.target?.value;
    if (!view || !this.onChunk) return;
    const text = this.decoder.decode(view, { stream: true });
    if (text) this.onChunk(text);
  };

  public getDeviceName(): string | null {
    return this.device?.name || null;
  }

  public isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.writeChar);
  }

  public async connect(onChunk: (chunk: string) => void, onDisconnected?: () => void): Promise<string> {
    if (!isWebBluetoothSupported()) {
      throw new Error('Web Bluetooth is not available on this browser or device. Use Chrome on Android/Desktop or switch to Wi-Fi TCP mode.');
    }

    const bt = (navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: {
          acceptAllDevices?: boolean;
          optionalServices: string[];
        }) => Promise<BleDeviceLike>;
      };
    }).bluetooth;

    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: ELM_BLE_SERVICES,
    });

    if (!device.gatt) {
      throw new Error('Selected Bluetooth device does not expose a GATT server.');
    }

    // Release any previous connection/listeners before binding a new session
    if (this.device || this.notifyChar || this.writeChar) {
      this.disconnect();
    }

    const server = await device.gatt.connect();
    let matchedService: BleServiceLike | null = null;
    for (const serviceUuid of ELM_BLE_SERVICES) {
      try {
        matchedService = await server.getPrimaryService(serviceUuid);
        break;
      } catch {
        // Continue probing next ELM327 BLE profile
      }
    }

    if (!matchedService) {
      server.disconnect();
      throw new Error('Compatible ELM327 BLE GATT UART service (FFF0/FFE0/NUS/18F0) not found on this adapter.');
    }

    let writeChar: BleCharacteristicLike | null = null;
    let notifyChar: BleCharacteristicLike | null = null;

    for (const uuid of ELM_BLE_WRITE_CHARS) {
      try {
        writeChar = await matchedService.getCharacteristic(uuid);
        break;
      } catch {
        // Try next
      }
    }
    for (const uuid of ELM_BLE_NOTIFY_CHARS) {
      try {
        notifyChar = await matchedService.getCharacteristic(uuid);
        break;
      } catch {
        // Try next
      }
    }

    if (!writeChar || !notifyChar) {
      const allChars = await matchedService.getCharacteristics();
      if (!writeChar) {
        writeChar = allChars.find(c => c.properties.write || c.properties.writeWithoutResponse) || null;
      }
      if (!notifyChar) {
        notifyChar = allChars.find(c => c.properties.notify || c.properties.indicate) || null;
      }
    }

    if (!writeChar || !notifyChar) {
      server.disconnect();
      throw new Error('Could not resolve BLE write/notify characteristics on adapter.');
    }

    this.onChunk = onChunk;
    try {
      await notifyChar.startNotifications();
      notifyChar.addEventListener('characteristicvaluechanged', this.boundNotifyHandler);
    } catch (err) {
      this.onChunk = null;
      try {
        notifyChar.removeEventListener('characteristicvaluechanged', this.boundNotifyHandler);
      } catch {
        // Non-fatal cleanup
      }
      server.disconnect();
      throw err instanceof Error
        ? err
        : new Error('Failed to start BLE notifications on ELM327 adapter.');
    }

    if (onDisconnected) {
      this.boundDisconnectHandler = onDisconnected;
      device.addEventListener('gattserverdisconnected', onDisconnected);
    }

    this.device = device;
    this.writeChar = writeChar;
    this.notifyChar = notifyChar;
    return device.name || 'ELM327 BLE Adapter';
  }

  public async writeCommand(command: string): Promise<void> {
    if (!this.writeChar || !this.device?.gatt?.connected) {
      throw new Error('BLE adapter is not connected.');
    }
    const payload = this.encoder.encode(`${command.trim()}\r`);
    // Split into <= 20-byte chunks for maximum compatibility with BLE 4.0 MTU
    const chunkSize = 20;
    for (let i = 0; i < payload.length; i += chunkSize) {
      const slice = payload.slice(i, i + chunkSize);
      if (this.writeChar.properties.writeWithoutResponse && typeof this.writeChar.writeValueWithoutResponse === 'function') {
        try {
          await this.writeChar.writeValueWithoutResponse(slice);
        } catch (err) {
          if (typeof this.writeChar.writeValue === 'function') {
            await this.writeChar.writeValue(slice);
          } else {
            throw err;
          }
        }
      } else if (typeof this.writeChar.writeValue === 'function') {
        await this.writeChar.writeValue(slice);
      } else {
        throw new Error('BLE characteristic does not support write operations.');
      }
      if (i + chunkSize < payload.length) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
  }

  public disconnect(): void {
    try {
      if (this.notifyChar) {
        this.notifyChar.removeEventListener('characteristicvaluechanged', this.boundNotifyHandler);
      }
      if (this.device && this.boundDisconnectHandler && typeof this.device.removeEventListener === 'function') {
        this.device.removeEventListener('gattserverdisconnected', this.boundDisconnectHandler);
      }
      if (this.device?.gatt?.connected) {
        this.device.gatt.disconnect();
      }
    } catch {
      // Non-fatal disconnect cleanup
    } finally {
      this.device = null;
      this.writeChar = null;
      this.notifyChar = null;
      this.boundDisconnectHandler = null;
      this.onChunk = null;
    }
  }
}

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

export class ElmSerialTransport {
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private keepReading = false;
  private decoder = new TextDecoder('ascii');
  private encoder = new TextEncoder();

  public isConnected(): boolean {
    return Boolean(this.port && this.writer);
  }

  public async connect(
    baudRate: number,
    onChunk: (chunk: string) => void,
    onDisconnected?: () => void
  ): Promise<string> {
    if (!isWebSerialSupported()) {
      throw new Error('Web Serial USB is not available on this browser. Use desktop Chrome/Edge or switch to Wi-Fi TCP mode.');
    }

    if (this.port || this.writer || this.reader) {
      await this.disconnect();
    }

    const serial = (navigator as unknown as {
      serial: { requestPort: () => Promise<SerialPortLike> };
    }).serial;

    const port = await serial.requestPort();
    await port.open({ baudRate: baudRate || 38400 });

    if (!port.readable || !port.writable) {
      await port.close().catch(() => {});
      throw new Error('USB serial port opened without readable/writable streams.');
    }

    this.port = port;
    this.writer = port.writable.getWriter();
    this.reader = port.readable.getReader();
    this.keepReading = true;

    // Background read loop pumping incoming ELM327 ASCII chunks
    (async () => {
      try {
        while (this.keepReading && this.reader) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value) {
            const text = this.decoder.decode(value, { stream: true });
            if (text) onChunk(text);
          }
        }
      } catch {
        // Stream aborted on disconnect
      } finally {
        if (this.keepReading && onDisconnected) {
          onDisconnected();
        }
      }
    })();

    return `USB Serial @ ${baudRate || 38400} baud`;
  }

  public async writeCommand(command: string): Promise<void> {
    if (!this.writer) {
      throw new Error('USB serial adapter is not connected.');
    }
    const payload = this.encoder.encode(`${command.trim()}\r`);
    await this.writer.write(payload);
  }

  public async disconnect(): Promise<void> {
    this.keepReading = false;
    try {
      if (this.reader) {
        await this.reader.cancel().catch(() => {});
        this.reader.releaseLock();
      }
      if (this.writer) {
        this.writer.releaseLock();
      }
      if (this.port) {
        await this.port.close().catch(() => {});
      }
    } catch {
      // Non-fatal
    } finally {
      this.reader = null;
      this.writer = null;
      this.port = null;
    }
  }
}

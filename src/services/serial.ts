import { NMEALineBuffer, parseNMEA } from '../parsers/nmea';
import type { NMEAMessage } from '../parsers/nmea';
import { UbxParser } from '../parsers/ubx';
import type { UbxMessage } from '../parsers/ubx';
import type { Protocol } from '../types/serial';

export type SerialDataCallback = (data: NMEAMessage | UbxMessage, raw: string | Uint8Array) => void;

export class SerialService {
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private reading = false;
  private nmeaBuffer = new NMEALineBuffer();
  private ubxParser = new UbxParser();
  private onData: SerialDataCallback | null = null;
  private onRawLine: ((line: string) => void) | null = null;

  get isConnected(): boolean {
    return this.port?.readable != null && this.reading;
  }

  setOnData(cb: SerialDataCallback): void {
    this.onData = cb;
  }

  setOnRawLine(cb: (line: string) => void): void {
    this.onRawLine = cb;
  }

  async requestAndOpen(baudRate: number): Promise<void> {
    this.port = await navigator.serial.requestPort();
    await this.port.open({ baudRate });
  }

  async startReading(protocol: Protocol): Promise<void> {
    if (!this.port || !this.port.readable) throw new Error('Port not open');

    this.reading = true;
    this.nmeaBuffer.reset();
    this.ubxParser.reset();

    const decoder = new TextDecoder();

    while (this.port.readable && this.reading) {
      this.reader = this.port.readable.getReader();
      try {
        while (this.reading) {
          const { value, done } = await this.reader.read();
          if (done || !value) break;

          // Always parse NMEA unless UBX-only mode
          if (protocol !== 'ubx') {
            const text = decoder.decode(value, { stream: true });
            const lines = this.nmeaBuffer.feed(text);
            for (const line of lines) {
              this.onRawLine?.(line);
              const msg = parseNMEA(line);
              if (msg) this.onData?.(msg, line);
            }
          }

          // Always feed UBX parser - needed for detection and mixed streams.
          // The UBX parser only triggers on valid 0xB5 0x62 frames,
          // so NMEA text bytes are harmlessly ignored.
          const messages = this.ubxParser.feed(value);
          for (const msg of messages) {
            this.onData?.(msg, value);
          }
        }
      } catch (err) {
        if (this.reading) {
          console.error('Serial read error:', err);
        }
      } finally {
        this.reader?.releaseLock();
        this.reader = null;
      }
    }
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.port?.writable) throw new Error('Port not writable');
    const writer = this.port.writable.getWriter();
    try {
      await writer.write(data);
    } finally {
      writer.releaseLock();
    }
  }

  async disconnect(): Promise<void> {
    this.reading = false;
    try {
      if (this.reader) {
        await this.reader.cancel();
        this.reader.releaseLock();
        this.reader = null;
      }
    } catch { /* ignore */ }
    try {
      await this.port?.close();
    } catch { /* ignore */ }
    this.port = null;
  }
}

export function isWebSerialSupported(): boolean {
  return 'serial' in navigator;
}

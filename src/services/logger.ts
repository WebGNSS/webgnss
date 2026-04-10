import type { NMEAMessage } from '../parsers/nmea';
import type { UbxMessage } from '../parsers/ubx';

export interface LogEntry {
  ts: number; // unix ms
  proto: 'nmea' | 'ubx';
  raw?: string; // original NMEA sentence
  msg: NMEAMessage | UbxMessage;
}

export class GNSSLogger {
  private entries: LogEntry[] = [];
  private recording = false;

  get isRecording(): boolean {
    return this.recording;
  }

  get entryCount(): number {
    return this.entries.length;
  }

  start(): void {
    this.entries = [];
    this.recording = true;
  }

  stop(): void {
    this.recording = false;
  }

  addNMEA(msg: NMEAMessage, raw: string): void {
    if (!this.recording) return;
    this.entries.push({ ts: Date.now(), proto: 'nmea', raw, msg });
  }

  addUBX(msg: UbxMessage): void {
    if (!this.recording) return;
    // Skip RAW frames (unrecognized messages)
    if (msg.type === 'RAW') return;
    this.entries.push({ ts: Date.now(), proto: 'ubx', msg });
  }

  download(filename = 'gnss-log.jsonl'): void {
    const lines = this.entries.map((e) => JSON.stringify(e));
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'application/jsonl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  getEntries(): LogEntry[] {
    return [...this.entries];
  }
}

export function parseLogFile(content: string): LogEntry[] {
  const entries: LogEntry[] = [];
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      entries.push(JSON.parse(trimmed));
    } catch { /* skip invalid lines */ }
  }
  return entries;
}

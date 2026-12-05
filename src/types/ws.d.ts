/**
 * Schmale Typbeschreibung für das Paket `ws` (Avatar-Probe, 05.12.2026): nur der Client-Teil, den
 * `src/lib/server/live/live-avatar.ts` braucht. Der Server-Mantel (`server/live-server.js`) nutzt `ws` ohne Typen.
 */
declare module "ws" {
  import type { IncomingMessage } from "node:http";

  export default class WebSocket {
    static readonly OPEN: number;
    constructor(url: string, options?: { headers?: Record<string, string> });
    readonly readyState: number;
    send(data: string | Buffer): void;
    close(code?: number, reason?: string): void;
    terminate(): void;
    on(event: "open", fn: () => void): this;
    on(event: "message", fn: (data: Buffer | ArrayBuffer | Buffer[], isBinary: boolean) => void): this;
    on(event: "close", fn: (code: number, reason: Buffer) => void): this;
    on(event: "error", fn: (e: Error) => void): this;
    on(event: "unexpected-response", fn: (req: unknown, res: IncomingMessage) => void): this;
  }
}

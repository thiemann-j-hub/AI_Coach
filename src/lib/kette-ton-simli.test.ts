import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SIMLI_FRIST_MS, createKettenTonSimli, gehoerteStueckeNachMs } from "./kette-ton-simli";
import type { LiveSimli } from "./live-simli";

/** Gesicht auf dem Sprechweg „Kette“ (08.12.2026): der Ton der Kette über eine nachgestellte Sitzung bei Simli. */

/** Ein Stück „MP3“ mit dieser Spieldauer; der nachgestellte Decoder liest die Dauer aus der Länge. */
const stueck = (ms: number) => new ArrayBuffer(ms);
const pcm = (ms: number) => new ArrayBuffer(ms * 24 * 2);

function aufbau(opts: { aktiv?: boolean } = {}) {
  let jetzt = 0;
  let hoerer: (on: boolean) => void = () => {};
  const gespielt: number[] = [];
  const simli = {
    aktiv: () => opts.aktiv ?? true,
    attach: vi.fn(),
    play: (p: ArrayBuffer) => void gespielt.push(p.byteLength / 48),
    // Wie die echte Sitzung: Beim Verwerfen meldet sie sofort „still“.
    interrupt: vi.fn(() => {
      hoerer(false);
      return 0;
    }),
    answerDone: vi.fn(),
    setMuted: vi.fn(),
    setPaused: vi.fn(),
    onSpeaking: (fn: (on: boolean) => void) => void (hoerer = fn),
    onEnde: vi.fn(),
    finish: vi.fn(async () => {}),
    close: vi.fn(),
  } satisfies LiveSimli;
  /** Entpacken auf Abruf, damit der Zustand dazwischen prüfbar ist. */
  const offen: Array<() => void> = [];
  const dekodiere = (mp3: ArrayBuffer) => new Promise<ArrayBuffer>((r) => offen.push(() => r(pcm(mp3.byteLength))));
  const ton = createKettenTonSimli(simli, dekodiere, () => jetzt);
  const spricht: boolean[] = [];
  let leer = 0;
  ton.onSpricht((s) => spricht.push(s));
  ton.onLeer(() => leer++);
  return {
    ton,
    simli,
    gespielt,
    spricht,
    leer: () => leer,
    /** Die Uhr vorstellen (auch die Zeitgeber) und Wartendes abarbeiten. */
    weiter: async (ms: number) => {
      jetzt += ms;
      await vi.advanceTimersByTimeAsync(ms);
    },
    /** Das nächste wartende Stück ist entpackt. */
    entpackt: async () => {
      await vi.advanceTimersByTimeAsync(0);
      offen.shift()?.();
      await vi.advanceTimersByTimeAsync(0);
    },
    simliSpricht: (on: boolean) => hoerer(on),
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("gehoerteStueckeNachMs", () => {
  it("zählt Stücke, die zu mindestens 40 % zu hören waren, der Reihe nach", () => {
    expect(gehoerteStueckeNachMs([1000, 2000], 0)).toBe(0);
    expect(gehoerteStueckeNachMs([1000, 2000], 399)).toBe(0);
    expect(gehoerteStueckeNachMs([1000, 2000], 400)).toBe(1);
    expect(gehoerteStueckeNachMs([1000, 2000], 1799)).toBe(1);
    expect(gehoerteStueckeNachMs([1000, 2000], 1800)).toBe(2);
    expect(gehoerteStueckeNachMs([], 5000)).toBe(0);
  });
});

describe("createKettenTonSimli", () => {
  it("gibt die Stücke nacheinander und in der Reihenfolge der Aufrufe an Simli", async () => {
    const a = aufbau();
    a.ton.spiele(stueck(1000));
    a.ton.spiele(stueck(2000));
    await a.entpackt();
    expect(a.gespielt).toEqual([1000]);
    await a.entpackt();
    expect(a.gespielt).toEqual([1000, 2000]);
  });

  it("läuft vom Aufruf bis Simli das Ende meldet; dann einmal „leer“ und die Antwort ist bei Simli abgeschlossen", async () => {
    const a = aufbau();
    a.ton.spiele(stueck(1000));
    expect(a.ton.laeuft()).toBe(true); // wird entpackt
    await a.entpackt();
    expect(a.ton.laeuft()).toBe(true); // an Simli gegangen, noch nicht zu hören
    expect(a.spricht).toEqual([]);
    await a.weiter(300);
    a.simliSpricht(true);
    expect(a.spricht).toEqual([true]);
    await a.weiter(1400);
    a.simliSpricht(false);
    expect(a.ton.laeuft()).toBe(false);
    expect(a.spricht).toEqual([true, false]);
    expect(a.leer()).toBe(1);
    expect(a.simli.answerDone).toHaveBeenCalledTimes(1);
  });

  it("meldet Simli „still“, während das nächste Stück schon unterwegs ist, läuft die Antwort weiter", async () => {
    const a = aufbau();
    a.ton.spiele(stueck(1000));
    await a.entpackt();
    a.simliSpricht(true);
    await a.weiter(1300);
    // Das zweite Stück geht gerade hinaus, Simli meldet aber noch das Ende des ersten.
    a.ton.spiele(stueck(2000));
    await a.entpackt();
    a.simliSpricht(false);
    expect(a.ton.laeuft()).toBe(true);
    expect(a.leer()).toBe(0);
    a.simliSpricht(true);
    await a.weiter(2400);
    a.simliSpricht(false);
    expect(a.ton.laeuft()).toBe(false);
    expect(a.leer()).toBe(1);
  });

  it("stopp verwirft den Rest bei Simli und nennt, wie viele Stücke zu hören waren", async () => {
    const a = aufbau();
    a.ton.spiele(stueck(1000));
    a.ton.spiele(stueck(2000));
    a.ton.spiele(stueck(2000));
    await a.entpackt();
    await a.entpackt();
    await a.entpackt();
    await a.weiter(400); // Strecke bis zum Hören zählt nicht
    a.simliSpricht(true);
    await a.weiter(1900); // erstes Stück ganz, vom zweiten 900 von 2000 ms
    expect(a.ton.stopp()).toBe(2);
    expect(a.simli.interrupt).toHaveBeenCalledTimes(1);
    expect(a.ton.laeuft()).toBe(false);
    // Das „still“ von Simli beim Verwerfen ist kein Ende einer Antwort.
    expect(a.leer()).toBe(0);
    expect(a.spricht).toEqual([true, false]);
  });

  it("nach einem Stopp zählt die nächste Antwort von vorn, und ein noch entpacktes altes Stück geht nicht mehr hinaus", async () => {
    const a = aufbau();
    a.ton.spiele(stueck(3000));
    expect(a.ton.stopp()).toBe(0);
    await a.entpackt(); // das alte Stück wird erst jetzt fertig
    expect(a.gespielt).toEqual([]);
    a.ton.spiele(stueck(1000));
    await a.entpackt();
    a.simliSpricht(true);
    await a.weiter(500);
    expect(a.ton.stopp()).toBe(1);
  });

  it("meldet Simli gar nichts, gilt der Ton nach Spieldauer plus Frist als gespielt", async () => {
    const a = aufbau();
    a.ton.spiele(stueck(1000));
    await a.entpackt();
    await a.weiter(1000 + SIMLI_FRIST_MS - 10);
    expect(a.ton.laeuft()).toBe(true);
    await a.weiter(20);
    expect(a.ton.laeuft()).toBe(false);
    expect(a.leer()).toBe(1);
  });

  it("ohne laufende Sitzung geht nichts hinaus, und nichts bleibt hängen", async () => {
    const a = aufbau({ aktiv: false });
    a.ton.spiele(stueck(1000));
    expect(a.ton.laeuft()).toBe(false);
    expect(a.gespielt).toEqual([]);
  });

  it("die Coach-Pause hält Bild und Ton bei Simli an", () => {
    const a = aufbau();
    a.ton.pausiere(true);
    expect(a.simli.setPaused).toHaveBeenCalledWith(true);
  });
});

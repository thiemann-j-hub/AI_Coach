import { describe, expect, it } from "vitest";
import { liveSimliSupported, pcm24zu16 } from "./live-simli";

/** Avatar-Probe, zweiter Weg (05.12.2026): Umrechnung des Tons von 24 kHz auf 16 kHz für Simli. */
const sinus = (hz: number, werte: number, amp = 10000) => Int16Array.from({ length: werte }, (_, i) => Math.round(amp * Math.sin((2 * Math.PI * hz * i) / 24000)));
const spitze = (x: Int16Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe("pcm24zu16", () => {
  it("macht aus je drei Werten zwei: 100 ms bleiben 100 ms", () => {
    const u = pcm24zu16();
    const aus = [...u.push(sinus(440, 2400)), ...u.flush()];
    expect(aus.length).toBe(1600);
  });

  it("ein gleichbleibender Pegel bleibt gleich (keine Verstärkung, kein Versatz)", () => {
    const u = pcm24zu16();
    const aus = u.push(new Int16Array(300).fill(5000));
    // Der allererste Wert glättet gegen die Stille davor.
    expect([...aus.slice(1)].every((v) => v === 5000)).toBe(true);
  });

  it("Sprache bleibt erhalten: ein Ton von 1 kHz kommt fast in voller Höhe an", () => {
    const u = pcm24zu16();
    const aus = u.push(sinus(1000, 4800));
    expect(spitze(aus.slice(10))).toBeGreaterThan(9300);
    expect(spitze(aus)).toBeLessThanOrEqual(10000);
  });

  it("was über der halben neuen Abtastrate liegt, wird deutlich gedämpft (kein Zischen)", () => {
    const u = pcm24zu16();
    const aus = u.push(sinus(11000, 4800));
    expect(spitze(aus.slice(10))).toBeLessThan(1500);
  });

  it("die Stückelung ändert nichts: beliebig lange Stücke ergeben denselben Ton wie ein Stück", () => {
    const ganz = sinus(700, 2401);
    const a = pcm24zu16();
    const amStueck = [...a.push(ganz), ...a.flush()];
    const b = pcm24zu16();
    const gestueckelt: number[] = [];
    for (const [von, bis] of [[0, 1], [1, 8], [8, 9], [9, 1000], [1000, 1003], [1003, 2401]]) gestueckelt.push(...b.push(ganz.subarray(von, bis)));
    gestueckelt.push(...b.flush());
    expect(gestueckelt).toEqual(amStueck);
  });

  it("übersteuert nicht: Vollausschlag bleibt im Wertebereich", () => {
    const u = pcm24zu16();
    const aus = u.push(new Int16Array(30).fill(32767));
    expect(spitze(aus)).toBeLessThanOrEqual(32767);
  });

  it("reset verwirft den Rest (Ins-Wort-Fallen): Die nächste Antwort beginnt sauber", () => {
    const u = pcm24zu16();
    u.push(new Int16Array(5).fill(20000));
    u.reset();
    expect(u.flush().length).toBe(0);
    const aus = u.push(new Int16Array(7).fill(0));
    expect([...aus]).toEqual([0, 0, 0, 0]);
  });

  it("ein leeres Stück ergibt nichts", () => {
    const u = pcm24zu16();
    expect(u.push(new Int16Array(0)).length).toBe(0);
    expect(u.flush().length).toBe(0);
  });
});

describe("liveSimliSupported", () => {
  it("ist ohne Browser falsch (der Menüpunkt fehlt dann)", () => {
    expect(liveSimliSupported()).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { VIDEO_KANTE_S, istVideoKopf, liveVideoSupported, videoNachfuehren } from "./live-video";

/** Avatar-Probe (05.12.2026): die reinen Entscheidungen des Videospielers. Den Rest prüft nur ein echter Browser. */
describe("istVideoKopf", () => {
  it("erkennt das Kopfstück am Kasten „ftyp“", () => {
    expect(istVideoKopf(new Uint8Array([0, 0, 0, 28, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x35]))).toBe(true);
  });

  it("ein Stück mit Bild oder Ton (Kasten „moof“) ist kein Kopfstück; zu kurze Stücke auch nicht", () => {
    expect(istVideoKopf(new Uint8Array([0, 0, 0, 100, 0x6d, 0x6f, 0x6f, 0x66]))).toBe(false);
    expect(istVideoKopf(new Uint8Array([0, 0, 0, 28, 0x66, 0x74]))).toBe(false);
    expect(istVideoKopf(new Uint8Array())).toBe(false);
  });
});

describe("videoNachfuehren", () => {
  it("ohne Puffer geschieht nichts", () => {
    expect(videoNachfuehren({ zeit: 0, bereiche: [] })).toEqual({ sprung: null, tempo: 1 });
  });

  it("an der Kante läuft das Bild im normalen Tempo", () => {
    expect(videoNachfuehren({ zeit: 9.8, bereiche: [[0.085, 10]] })).toEqual({ sprung: null, tempo: 1 });
  });

  it("kleiner Rückstand wird mit etwas höherem Tempo aufgeholt", () => {
    expect(videoNachfuehren({ zeit: 8.5, bereiche: [[0.085, 10]] })).toEqual({ sprung: null, tempo: 1.08 });
  });

  it("großer Rückstand wird übersprungen, bis kurz vor die Kante", () => {
    expect(videoNachfuehren({ zeit: 2, bereiche: [[0.085, 10]] })).toEqual({ sprung: 10 - VIDEO_KANTE_S, tempo: 1 });
  });

  it("beginnt der Puffer später als die Abspielstelle (das erste Bild liegt bei 0,085 s), geht es an seinen Anfang", () => {
    expect(videoNachfuehren({ zeit: 0, bereiche: [[0.085, 0.6]] })).toEqual({ sprung: 0.085, tempo: 1 });
  });

  it("in einer Lücke geht es an den Anfang der nächsten Spanne", () => {
    expect(videoNachfuehren({ zeit: 5, bereiche: [[0, 5], [5.4, 6]] })).toEqual({ sprung: 5.4, tempo: 1 });
  });

  it("bleibt das Bild kurz vor einer Lücke stehen (Verbindungswechsel), geht es sofort hinüber", () => {
    expect(videoNachfuehren({ zeit: 11.32, bereiche: [[0.085, 11.39], [11.62, 12.4]], steht: true })).toEqual({ sprung: 11.62, tempo: 1 });
    // Solange es läuft, bleibt es dabei: Die Lücke ist erst ein Fall, wenn die Stelle sie erreicht.
    expect(videoNachfuehren({ zeit: 11.32, bereiche: [[0.085, 11.39], [11.62, 12.4]] })).toEqual({ sprung: null, tempo: 1.08 });
  });

  it("bleibt das Bild mitten in der letzten Spanne stehen, geht es an die Kante", () => {
    expect(videoNachfuehren({ zeit: 5, bereiche: [[0.085, 7]], steht: true })).toEqual({ sprung: 7 - VIDEO_KANTE_S, tempo: 1 });
    // An der Kante zu stehen ist normal (das nächste Stück kommt gleich).
    expect(videoNachfuehren({ zeit: 6.9, bereiche: [[0.085, 7]], steht: true })).toEqual({ sprung: null, tempo: 1 });
  });

  it("am Ende des Puffers ohne weitere Spanne wartet das Bild auf das nächste Stück", () => {
    expect(videoNachfuehren({ zeit: 10, bereiche: [[0.085, 10]] })).toEqual({ sprung: null, tempo: 1 });
  });

  it("nach dem Räumen (die Stelle liegt vor dem Puffer) springt es nicht hinter den Anfang der letzten Spanne zurück", () => {
    expect(videoNachfuehren({ zeit: 1, bereiche: [[20, 20.1]] })).toEqual({ sprung: 20, tempo: 1 });
  });
});

describe("liveVideoSupported", () => {
  it("ist ohne Browser falsch (der Client bittet dann nicht um das Gesicht)", () => {
    expect(liveVideoSupported()).toBe(false);
  });
});

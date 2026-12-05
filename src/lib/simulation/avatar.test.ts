import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  AVATAR_GESICHTER,
  SIMLI_MUSTER,
  SIMLI_MUSTER_JE_PORTRAET,
  avatarErlaubt,
  avatarFuerStimme,
  avatarWege,
  coachAvatarScope,
  istAvatarGesicht,
  simliEigeneGesichter,
  simliGesichtFuer,
  simliKonfiguriert,
} from "./avatar";
import { LIVE_VOICES } from "./live-voices";

/** Avatar-Probe (05.12.2026): Schalter, Zuordnung Stimme → Gesicht, Namensprüfung. */
describe("Schalter COACH_AVATAR", () => {
  it("steht ohne Eintrag auf „nur Betreiber-Konten“", () => {
    expect(coachAvatarScope({})).toBe("admin");
    expect(avatarErlaubt(true, {})).toBe(true);
    expect(avatarErlaubt(false, {})).toBe(false);
  });

  it("„off“ schaltet die Probe für alle ab, auch für Betreiber-Konten", () => {
    expect(coachAvatarScope({ COACH_AVATAR: " Off " })).toBe("off");
    expect(avatarErlaubt(true, { COACH_AVATAR: "off" })).toBe(false);
  });

  it("kein Wert öffnet die Probe für alle: „on“ und „all“ bleiben bei den Betreiber-Konten", () => {
    for (const wert of ["on", "all", "true", "1", "admin", ""]) {
      expect(coachAvatarScope({ COACH_AVATAR: wert })).toBe("admin");
      expect(avatarErlaubt(false, { COACH_AVATAR: wert })).toBe(false);
    }
  });
});

describe("Gesicht zur Stimme", () => {
  it("jede Stimme der Liste bekommt ein fotorealistisches Gesicht des passenden Geschlechts", () => {
    for (const v of LIVE_VOICES) {
      const gesicht = avatarFuerStimme(v.id);
      expect(gesicht, v.id).not.toBeNull();
      expect(v.gender === "w" ? ["Kira", "Vera"] : ["Paul", "Sam"], v.id).toContain(gesicht);
    }
  });

  it("reife und bestimmte Stimmen bekommen das ältere Gesicht", () => {
    expect(avatarFuerStimme("Gacrux")).toBe("Vera"); // mature
    expect(avatarFuerStimme("Kore")).toBe("Vera"); // firm
    expect(avatarFuerStimme("Despina")).toBe("Kira"); // smooth
    expect(avatarFuerStimme("Charon")).toBe("Paul"); // informative
    expect(avatarFuerStimme("Orus")).toBe("Paul"); // firm
    expect(avatarFuerStimme("Puck")).toBe("Sam"); // upbeat
  });

  it("eine unbekannte Stimme bekommt kein Gesicht (das Gespräch läuft dann nur mit Ton)", () => {
    expect(avatarFuerStimme("Unbekannt")).toBeNull();
    expect(avatarFuerStimme(null)).toBeNull();
    expect(avatarFuerStimme(undefined)).toBeNull();
  });
});

describe("Namensprüfung", () => {
  it("lässt nur die geprüften Namen durch", () => {
    for (const n of AVATAR_GESICHTER) expect(istAvatarGesicht(n)).toBe(true);
    for (const n of ["paul", "Ben", "", null, undefined, 7, { avatar_name: "Paul" }]) expect(istAvatarGesicht(n)).toBe(false);
  });
});

describe("Zweiter Weg: Simli", () => {
  const K = { SIMLI_API_KEY: "x" };
  const EIGEN = "0f0e0d0c-1111-2222-3333-444455556666";

  it("steht nur im Menü, wenn der Schlüssel liegt, und nur für Betreiber-Konten", () => {
    expect(simliKonfiguriert({})).toBe(false);
    expect(simliKonfiguriert({ SIMLI_API_KEY: "  " })).toBe(false);
    expect(avatarWege(true, {})).toEqual(["google"]);
    expect(avatarWege(true, K)).toEqual(["google", "simli"]);
    expect(avatarWege(false, K)).toEqual([]);
    expect(avatarWege(true, { ...K, COACH_AVATAR: "off" })).toEqual([]);
  });

  it("jede Rolle mit Porträt bekommt das Mustergesicht, das ihrem Porträt am nächsten kommt", () => {
    expect(simliGesichtFuer({ szenarioId: "sim-feedback-jansen", stimme: "Despina" }, K)).toEqual({ faceId: SIMLI_MUSTER.Anna, name: "Anna" });
    expect(simliGesichtFuer({ szenarioId: "sim-peer-lang", stimme: "Charon" }, K)).toEqual({ faceId: SIMLI_MUSTER.Victor, name: "Victor" });
    expect(simliGesichtFuer({ szenarioId: "sim-handover-sommer", stimme: "Kore" }, K)?.name).toBe("Kate");
    // Varianten teilen das Porträt des Grundszenarios.
    expect(simliGesichtFuer({ szenarioId: "sim-feedback-kroll-v2", portraet: "sim-feedback-kroll", stimme: "Puck" }, K)?.name).toBe("Mateo");
  });

  it("die Zuordnung deckt alle Porträts ab und nennt nur vorhandene Mustergesichter", () => {
    const dateien = readdirSync(path.resolve(__dirname, "../../../public/personas")).filter((f) => f.endsWith(".jpg")).map((f) => f.slice(0, -4));
    expect(Object.keys(SIMLI_MUSTER_JE_PORTRAET).sort()).toEqual(dateien.sort());
    for (const name of Object.values(SIMLI_MUSTER_JE_PORTRAET)) expect(SIMLI_MUSTER[name]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("Rollen ohne Porträt (eigene Szenarien) bekommen ein Mustergesicht nach der Stimme", () => {
    expect(simliGesichtFuer({ szenarioId: "ws-mein-1", stimme: "Despina" }, K)).toEqual({ faceId: SIMLI_MUSTER.Anna, name: "Anna" });
    expect(simliGesichtFuer({ szenarioId: "ws-mein-1", stimme: "Gacrux" }, K)).toEqual({ faceId: SIMLI_MUSTER.Sophie, name: "Sophie" });
    expect(simliGesichtFuer({ szenarioId: "ws-mein-1", stimme: "Puck" }, K)).toEqual({ faceId: SIMLI_MUSTER.Lukas, name: "Lukas" });
    expect(simliGesichtFuer({ szenarioId: "ws-mein-1", stimme: "Charon" }, K)).toEqual({ faceId: SIMLI_MUSTER.Victor, name: "Victor" });
    expect(simliGesichtFuer({ szenarioId: "ws-mein-1", stimme: "Unbekannt" }, K)).toBeNull();
  });

  it("ein eigenes Gesicht des Szenarios geht vor, dann das eigene für alle", () => {
    const env = { ...K, SIMLI_FACES: JSON.stringify({ "sim-feedback-jansen": EIGEN, "*": SIMLI_MUSTER.Lukas }) };
    expect(simliGesichtFuer({ szenarioId: "sim-feedback-jansen", stimme: "Despina" }, env)).toEqual({ faceId: EIGEN, name: "eigen" });
    expect(simliGesichtFuer({ szenarioId: "anderes", stimme: "Despina" }, env)).toEqual({ faceId: SIMLI_MUSTER.Lukas, name: "eigen" });
    // Ein eigenes Gesicht für das Porträt gilt auch für die Varianten des Szenarios.
    expect(simliGesichtFuer({ szenarioId: "sim-feedback-jansen-v2", portraet: "sim-feedback-jansen", stimme: "Despina" }, env)).toEqual({ faceId: EIGEN, name: "eigen" });
    // Mit eigenem Gesicht braucht es keine bekannte Stimme.
    expect(simliGesichtFuer({ szenarioId: "anderes", stimme: null }, env)).toEqual({ faceId: SIMLI_MUSTER.Lukas, name: "eigen" });
  });

  it("Unlesbares und Einträge, die keine Kennung sind, zählen nicht", () => {
    expect(simliEigeneGesichter({ SIMLI_FACES: "kein json" })).toEqual({});
    expect(simliEigeneGesichter({ SIMLI_FACES: "[1,2]" })).toEqual({});
    expect(simliEigeneGesichter({ SIMLI_FACES: JSON.stringify({ a: "nicht-gueltig", b: 7, c: EIGEN }) })).toEqual({ c: EIGEN });
  });
});

import { describe, expect, it } from "vitest";
import { AVATAR_GESICHTER, avatarErlaubt, avatarFuerStimme, coachAvatarScope, istAvatarGesicht } from "./avatar";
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

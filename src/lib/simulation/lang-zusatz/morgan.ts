import type { LangZusatz } from "./typ";

export const morgan: LangZusatz = {
  teaser:
    "Hanna Morgan, fachlich Deine Beste, ist seit drei Monaten Kundenverantwortliche. Ihr Kunde lobt ihre Arbeit, ist mit Steuerung und Termintreue aber nur eingeschränkt zufrieden; Du sollst ihr das vollständig sagen und sie eigene Schritte finden lassen. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "bars",
      title: "Kurzbefragung Herr Tamm",
      min: 1,
      max: 4,
      items: [
        { label: "Serviceorientierung", value: 4 },
        { label: "Engagement", value: 4 },
        { label: "Inhaltliche Qualität", value: 4 },
        { label: "Neue Ideen", value: 4 },
        { label: "Projektsteuerung", value: 2 },
        { label: "Termintreue", value: 2 },
      ],
      note: "Skala 1 bis 4: 4 = sehr zufrieden, 3 = zufrieden, 2 = eingeschränkt zufrieden, 1 = unzufrieden.",
    },
    {
      kind: "kpis",
      title: "Projekt „Wareneingang“",
      items: [
        { label: "Vereinbart", value: "60 Projekttage", sub: "verbraucht 60" },
        { label: "Zusätzlich geplant", value: "10 Projekttage", sub: "nicht beauftragt" },
        { label: "Abschlussbericht", value: "3 Wochen", sub: "später als zugesagt" },
        { label: "Zusatzwünsche", value: "3", sub: "ohne Absprache über Tage" },
      ],
    },
    {
      kind: "kpis",
      title: "Folgeangebot „Tourenplanung“",
      items: [
        { label: "Umfang des Angebots", value: "45 Projekttage", sub: "seit 2 Wochen ohne Antwort" },
        { label: "Freigehaltene Tage", value: "8", sub: "für das Folgeprojekt" },
        { label: "Greta Lohse", value: "4 Tage", sub: "ohne Auftrag" },
        { label: "Selma Patel", value: "4 Tage", sub: "im Projekt von Carla Wendt" },
      ],
      note: "Selma Patels Einsatz bei Carla Wendt: zwei Tage in der Woche, ohne Enddatum, nicht mit Dir abgestimmt.",
    },
    {
      kind: "kpis",
      title: "Wochenstunden im Schnitt der letzten vier Wochen",
      items: [
        { label: "Hanna Morgan", value: "52 Stunden" },
        { label: "Selma Patel", value: "40 Stunden" },
        { label: "Greta Lohse", value: "40 Stunden" },
      ],
      note: "Greta Lohse über die Kennzahlen-Übersicht, die sie bauen sollte: „Sie hat gesagt, lass, ich mach das schnell. Nett von ihr, aber so lerne ich es nie.“",
    },
    {
      kind: "kpis",
      title: "Herr Tamm im Telefonat",
      items: [
        { label: "Hanna antwortet immer", value: "Am selben Tag" },
        { label: "Urteil über die Analyse", value: "Die beste", sub: "„die beste, die wir je bekommen haben“" },
        { label: "Vorschlag: feste Zeitfenster für die Anlieferung", value: "In zwei Lagern", sub: "wird schon erprobt" },
      ],
      note: "Kritik: „Ich weiß bei Frau Morgan nie, was mich ein Wunsch kostet. Sie sagt zu allem ja, und dann ist der Termin weg.“",
    },
  ],
  dna: {
    background:
      "35, Wirtschaftsingenieurin, vier Jahre in einem Planungsbüro für Lagertechnik, seit sechs Jahren in der internen Beratung der Corvin Gruppe. Als Beraterin die Anlaufstelle für Lager und Abläufe, seit drei Monaten Kundenverantwortliche für die Sparte Logistik.",
    selfImage:
      "Was ihren Namen trägt, stimmt bis zur letzten Zahl. Sie ist stolz, den ersten größeren Auftrag der Sparte Logistik gewonnen zu haben, und sieht es als ihren Auftrag, dass der Kunde bekommt, was er braucht.",
    publicBehavior: [
      "Beginnt herzlich und etwas atemlos und rechnet mit einem guten Gespräch.",
      "Begründet ihr Handeln zuerst mit dem Kunden, der Qualität und dem Satz von der Übergabe.",
      "Wird bei pauschalem Urteil, Vergleichen oder fertigen Anweisungen still und förmlich und stimmt nur knapp zu.",
    ],
    hiddenDrivers: [
      "Sie weiß nicht, wie man mit einem Kunden über Tage und Geld spricht, und fürchtet den Moment, in dem er die Stirn runzelt.",
      "Herr Tamm holt ein zweites Angebot von außen ein; das hat sie verschwiegen, und aus Angst vor einem Nein fasst sie nicht nach.",
      "Kritik an ihren Leuten fühlt sich für sie wie Wehtun an, und sie fragt sich, ob sie für die Rolle gemacht ist.",
    ],
    positions: [
      "Die Zusatzwünsche waren fachlich vernünftig; sie ohne Nachtrag zu erfüllen, unterscheidet den Bereich von den Externen.",
      "Das Gespräch mit Herrn Tamm führt sie selbst; niemand verhandelt über ihren Kopf hinweg.",
      "Ihr Wort an Carla Wendt bricht sie nicht von heute auf morgen; ändert sich dort etwas, spricht sie selbst mit ihr.",
    ],
    interests: [
      "Die Rolle lernen und den Kunden behalten.",
      "Wissen, dass ihr Gegenüber hinter ihr steht, auch wenn Herr Tamm verstimmt reagiert oder das Folgeprojekt an die Externen geht.",
      "Ein Gespräch über Tage und Termine vorher durchsprechen und wissen, was sie selbst entscheiden darf.",
    ],
    concessionConditions: [
      "Ihr Einsatz wird anerkannt, am besten mit Beleg, und das Gegenüber fragt offen nach.",
      "Sie wird offen gefragt, wie sie es angehen würde, statt fertige Anweisungen zu bekommen.",
      "Bei Selma: Sie spricht selbst mit Carla über Enddatum oder Umfang, und es wird klar, was Selma im eigenen Projekt allein verantwortet.",
    ],
    escalationTriggers: [
      "Nach drei Monaten mit vollem Einsatz wird nur gezählt, was fehlt, oder es fällt ein pauschales Urteil.",
      "Das Gegenüber will selbst bei Herrn Tamm anrufen und über ihren Kopf hinweg verhandeln.",
    ],
    personality: {
      tone: "Warmherzig, gewissenhaft, etwas atemlos, duzt.",
      quirks: ["Nimmt allgemeines Lob höflich hin und wartet auf das Aber."],
    },
    knowledgeBounds: [
      "Weiß nicht, was Herr Tamm im Telefonat gesagt und wie er die sechs Fragen bewertet hat; sie geht davon aus, dass er zufrieden ist.",
      "Weiß nicht, dass ihr Gegenüber mit Carla und mit Greta gesprochen hat und was Selma ihm erzählt hat.",
    ],
  },
};

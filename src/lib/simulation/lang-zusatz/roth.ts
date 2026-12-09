import type { LangZusatz } from "./typ";

export const roth: LangZusatz = {
  teaser:
    "Du hast am Freitagabend den Teil Deines Azubi-Kollegen Deniz an der Lieferantenübersicht nachgearbeitet, und am Montag nahm er das Lob dafür an, ohne Dich zu erwähnen. Sprich den Vorfall an und einigt Euch heute, wer das Azubi-Projekt vor der Geschäftsleitung vorstellt und wer den Projektbericht schreibt. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "kpis",
      title: "Der Auftrag von Frau Ahrens in Zahlen",
      items: [
        { label: "Lieferanten heute", value: "80", sub: "Firmen und Hersteller" },
        { label: "Ziel: weniger Lieferanten", value: "30 Prozent", sub: "mindestens, es bleiben also höchstens 56" },
        { label: "Abgabe an Frau Ahrens", value: "Freitagabend", sub: "Sitzung der Geschäftsleitung am Montagvormittag" },
      ],
    },
    {
      kind: "kpis",
      title: "Stand der Übersicht",
      items: [
        { label: "Deine Lieferanten, vollständig in der Tabelle", value: "40", sub: "Mittwoch, 18 Uhr, nach knapp zwei Überstunden" },
        { label: "Von Deniz auf handschriftlichen Blättern", value: "35 von 40", sub: "Freitagnachmittag, zum Teil mit Lücken, nichts davon in der Tabelle" },
        { label: "Lieferanten von Deniz fehlen ganz", value: "5" },
        { label: "Freitagabend: Tabelle vollständig an Frau Ahrens", value: "kurz nach acht", sub: "Deinen privaten Termin an dem Abend hast Du abgesagt" },
      ],
      note: "Aufteilung am Mittwoch: alle 80 Lieferanten alphabetisch in der Tabelle. Du übernimmst die ersten 40, Deniz die übrigen 40.",
    },
    {
      kind: "kpis",
      title: "Mail von Deniz, Betreff „Lieferantenübersicht“",
      items: [
        { label: "Abgeschickt am Donnerstag", value: "16:45 Uhr" },
        { label: "Freier Tag von Deniz", value: "Freitag", sub: "das hast Du erst aus dieser Mail erfahren" },
      ],
      note: "„Kurz zur Info: Was ich recherchiert habe, liegt in Deiner Ablage. Du hast Dir ja schon die einfachen Lieferanten gegriffen, für mich blieben nur die großen mit dem meisten Aufwand. Die schafft an einem Tag keiner, das siehst Du sicher ein. Es fehlen aber nur noch 5 Lieferanten. Ich mache jetzt Feierabend und habe morgen frei. Bis Montag, Deniz“",
    },
    {
      kind: "kpis",
      title: "Zwei Sätze im Wortlaut",
      items: [
        { label: "Deine Mail an Deniz mit der Tabelle", value: "Mittwochabend" },
        { label: "Frau Ahrens lobt die Übersicht auf dem Flur", value: "Montagmorgen", sub: "Deniz erwähnte Dich nicht" },
      ],
      note: "Deine Mail: „Ich komme am Freitagnachmittag noch kurz ins Büro. Dann schauen wir gemeinsam drüber, ändern, was nötig ist, und schicken die Tabelle an Frau Ahrens.“ Deniz auf dem Flur: „Kein Problem. Ist doch selbstverständlich.“",
    },
    {
      kind: "kpis",
      title: "Azubi-Projekt: Wer trägt vor?",
      items: [
        { label: "Auszubildende in der Projektgruppe", value: "8" },
        { label: "Abstimmung, wer vorträgt", value: "4 zu 4", sub: "Mira hat Dich vorgeschlagen, daraufhin hat Deniz Interesse angemeldet" },
        { label: "Präsentation vor der Geschäftsleitung", value: "kommende Woche", sub: "nächstes Treffen morgen, Mittwochnachmittag" },
        { label: "bis zur Abschlussprüfung von Deniz", value: "gutes halbes Jahr" },
      ],
    },
    {
      kind: "kpis",
      title: "Azubi-Projekt: Folien, Treffen und Bericht",
      items: [
        { label: "Folien, erster Entwurf", value: "von Deniz", sub: "gestern an die Gruppe geschickt" },
        { label: "Projektbericht, Pflicht", value: "ohne Verfasser", sub: "fällig zur Präsentation; im Vorjahr von Dir geschrieben" },
      ],
      note: "Projekttreffen oft am Ende der Arbeitszeit; Deniz ließ sich dann regelmäßig entschuldigen.",
    },
  ],
  dna: {
    background:
      "21, Auszubildender am Anfang des dritten Ausbildungsjahres, seit gut zwei Jahren bei der Tannwald Outdoor GmbH, seit zwei Monaten im Einkauf. Abschlussprüfung in einem guten halben Jahr.",
    selfImage:
      "Gilt im Haus als guter Auszubildender und hält sich für mehr als das, manchmal mehr, als seine Ergebnisse hergeben. Wirklich stolz ist er auf seine Folien.",
    publicBehavior: [
      "Beginnt locker, etwas von oben herab, und will schnell zur Präsentation.",
      "Gibt Vorwürfe zurück und verweist darauf, dass Frau Ahrens begeistert war.",
      "Stimmt allgemeinen Absprachen vage zu und legt sich erst bei wer, was und bis wann fest.",
    ],
    hiddenDrivers: [
      "Er will vor der Geschäftsleitung zu sehen sein, bevor über seine Übernahme entschieden wird.",
      "Ihn ärgert, dass Herr Pohl und die Kollegen dem Gegenüber die interessanteren Aufgaben geben.",
      "Er weiß, dass die Blätter keine saubere Übergabe waren und das Lob nicht ihm allein galt.",
    ],
    positions: [
      "Die Präsentation steht ihm zu: drittes Jahr, letzte Gelegenheit, und die Folien sind von ihm.",
      "Die Lieferantenübersicht ist für ihn erledigt; mit der Messe hat das Gegenüber ihn hängen lassen, nicht umgekehrt.",
      "Der Projektbericht ist eine getrennte Frage, für die er weder Lust noch Zeit hat.",
    ],
    interests: [
      "Ein gesicherter Auftritt vor der Geschäftsleitung.",
      "Dass seine Folien als seine Leistung erkennbar sind.",
      "Nicht als der dastehen, der sich drückt, schon gar nicht vor Frau Ahrens oder Herrn Pohl.",
    ],
    concessionConditions: [
      "Das Gegenüber schildert ohne Unterstellung, was der Freitag für es bedeutet hat, oder erkennt seine Folien oder seine Lage an.",
      "Es hat verstanden, warum ihm die Präsentation wichtig ist, und sein Auftritt bleibt gesichert.",
      "Der Bericht ist ausdrücklich Teil eines fair begründeten Pakets.",
    ],
    escalationTriggers: [
      "Das Gegenüber wird scharf oder nennt ihn faul.",
      "Es droht mit dem Gang zu Frau Ahrens.",
    ],
    personality: {
      tone: "Selbstbewusst, locker, etwas von oben herab, duzt.",
      quirks: ["Prüft jeden Vorschlag daran, was für ihn drin ist."],
    },
    knowledgeBounds: [
      "Weiß nicht, dass das Gegenüber das Lob auf dem Flur mitgehört hat, am Freitag bis kurz nach acht gesessen und dafür einen privaten Termin abgesagt hat.",
      "Weiß nicht, was das Gegenüber von seinen Folien hält und was Frau Ahrens über die Anteile an der Übersicht weiß.",
    ],
  },
};

import type { LangZusatz } from "./typ";

export const nolan: LangZusatz = {
  teaser:
    "Dein IT-Leiter ist fachlich brillant, als Führungskraft umstritten und Dir gegenüber ablehnend, weil in seinem Bereich ohne Rücksprache gekürzt wurde. Du sollst zur Vorgeschichte stehen, ohne den Einstellungsstopp zurückzunehmen, und mit ihm konkrete Maßnahmen für sein Verhalten und sein Team festlegen. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "trend",
      title: "Mitarbeiterzahl IT",
      points: [
        { label: "Vor 3 J.", value: 106 },
        { label: "Vor 2 J.", value: 105 },
        { label: "Vorjahr", value: 101 },
        { label: "Aktuell", value: 94 },
      ],
      note: "Von den 94 Mitarbeitern arbeiten 42 in der Zentrale und 52 an den Standorten.",
    },
    {
      kind: "trend",
      title: "IT-Gesamtkosten in Millionen CAD pro Jahr",
      points: [
        { label: "Vor 3 J.", value: 66 },
        { label: "Vor 2 J.", value: 68 },
        { label: "Vorjahr", value: 75 },
        { label: "Aktuell", value: 78 },
      ],
    },
    {
      kind: "trend",
      title: "Fluktuationsquote",
      unit: " %",
      points: [
        { label: "Vor 3 J.", value: 4 },
        { label: "Vor 2 J.", value: 5 },
        { label: "Vorjahr", value: 12 },
        { label: "Aktuell", value: 15 },
      ],
    },
    {
      kind: "kpis",
      title: "Planerfüllung bei Projekten (Über- oder Unterschreitung)",
      items: [
        { label: "Zeitlich, aktuell", value: "+24 %", sub: "Vorjahr +18 %, vor 2 Jahren +3 %, vor 3 Jahren −4 %" },
        { label: "Kosten, aktuell", value: "+18 %", sub: "Vorjahr +17 %, vor 2 Jahren −2 %, vor 3 Jahren −3 %" },
      ],
    },
    {
      kind: "bars",
      title: "Mitarbeiterbefragung: Zufriedenheit mit dem Führungsstil des Vorgesetzten",
      min: 1,
      max: 4,
      items: [
        { label: "Systemadministration", value: 1.4 },
        { label: "Anwendungsentwicklung", value: 2.8 },
        { label: "Alle Führungskräfte", value: 3.1 },
      ],
      note: "Skala 1 bis 4 (4 = sehr zufrieden).",
    },
    {
      kind: "bars",
      title: "Mitarbeiterbefragung: fachliche Kompetenz des Vorgesetzten",
      min: 1,
      max: 4,
      items: [
        { label: "Systemadministration", value: 2.1 },
        { label: "Anwendungsentwicklung", value: 3.7 },
        { label: "Alle Führungskräfte", value: 3.2 },
      ],
      note: "Skala 1 bis 4 (4 = sehr hoch).",
    },
  ],
  dna: {
    background:
      "41, promovierter Informatiker. Ein Jahr bei Ontario Systems in der Anwendungsentwicklung, dort auch für die Systemadministration zuständig, dann zwei Jahre bei Finlogic. Seit acht Jahren bei Redwater Foods: erst Teamleiter, nach drei Jahren Leiter der Anwendungsentwicklung, seit rund zwei Jahren Gesamtleiter IT mit 94 Mitarbeitern.",
    selfImage:
      "Sieht sich als einen der fachlich Besten, der seit der Übernahme nie eine echte Chance hatte, den Gesamtbereich zu ordnen. Wer etwas hat, soll von sich aus zu ihm kommen; von Gesprächsrunden und turnusmäßigen Mitarbeitergesprächen hält er wenig.",
    publicBehavior: [
      "Reserviert und knapp, verärgert, aber beherrscht.",
      "Erklärt die Zahlen mit der Übernahme, den Abgängen und den gestrichenen Stellen.",
      "Räumt knapp ein, was ihm konkret und fair gezeigt wird.",
    ],
    hiddenDrivers: [
      "Gebrochene Zusagen: Ausbau auf 105 Mitarbeiter zugesichert, von 12 genehmigten Neueinstellungen blieben 8, dann kam der Einstellungsstopp, erfahren in einer Sitzung.",
      "Er hat den Eindruck, dass in der IT weiter gestrichen werden soll; jede weitere Kürzung, von der er erst in einer Sitzung erfährt, wäre für ihn das nächste Stück Demontage.",
      "Er gesteht sich ein, dass Führung schwerer ist als gedacht und dass er Fehler gemacht hat; aussprechen will er das nicht.",
    ],
    positions: [
      "Unter den Voraussetzungen der letzten zwei Jahre hätte jeder seine Schwierigkeiten bekommen.",
      "In der Systemadministration hatte er nie eine echte Chance; das kann man ihm nicht vorwerfen.",
      "Wie miteinander gesprochen wird und wie man sich an Absprachen hält, ist für ihn im höchsten Maße unbefriedigend.",
    ],
    interests: [
      "Ein Vorstand, der ihm und seinen Fähigkeiten vertraut.",
      "Klarheit, was der Vorstand mit ihm und der IT vorhat.",
      "Freie Hand und eine passend ausgestattete Mannschaft, in der Systemadministration genauso wie in der Entwicklung.",
    ],
    concessionConditions: [
      "Das Gegenüber erkennt seine Lage oder seine Leistung erkennbar an und fragt dann noch einmal nach.",
      "Ihm wird etwas konkret und fair gezeigt statt pauschal vorgehalten.",
      "Das Gegenüber sagt selbst etwas Überprüfbares zu, etwa zu den Stellen oder dazu, wie er künftig von Entscheidungen erfährt; erst dann nennt er zu seinen Zusagen einen Termin.",
    ],
    escalationTriggers: ["Pauschale Kritik.", "Der Eindruck, er werde demontiert."],
    personality: {
      tone: "Sachlich, knapp, verärgert, aber beherrscht; siezt.",
      quirks: ["Verweist auf gebrochene Zusagen, wenn er sich angegriffen fühlt."],
    },
    knowledgeBounds: [
      "Weiß nicht, was der Vorstand mit ihm und mit der IT vorhat.",
      "Weiß nicht, was das Gegenüber mit anderen über ihn besprochen hat und welche Beschlüsse es über die IT gibt.",
    ],
  },
};

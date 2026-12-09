import type { LangZusatz } from "./typ";

export const engel: LangZusatz = {
  teaser:
    "Dein Mitarbeiter Tobias Engel ist aus dem zweiten Lernabschnitt seiner Weiterbildung zurück, und aus der Abteilung werden Probleme in der Zusammenarbeit mit ihm an Dich herangetragen. Kläre mit ihm die Zusammenarbeit, stelle klar, dass der Abschluss keinen Anspruch auf die Stellvertretung begründet, und gewinne ihn für einen Fachvortrag. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "kpis",
      title: "Arbeitslast seit der Rückkehr (Auswertung der Abteilung)",
      items: [
        { label: "Offene Vorgänge bei der Rückkehr vor zehn Tagen", value: "46", sub: "nach dem ersten Lernabschnitt waren es 38" },
        { label: "Davon von der Aushilfe zurückgelegt", value: "31", sub: "mit dem Vermerk „bitte Herr Engel“" },
        { label: "Überstunden", value: "14 Stunden", sub: "in den ersten acht Arbeitstagen" },
        { label: "Vorgänge seither erledigt", value: "17", sub: "noch offen: 29" },
      ],
      note: "Wochenstunden: Aushilfe 20, Herr Engel 40.",
    },
    {
      kind: "kpis",
      title: "Die Vereinbarung zur Weiterbildung",
      items: [
        { label: "Lernabschnitte abgeschlossen", value: "Zwei von fünf", sub: "je drei Monate am Controller-Kolleg, dazwischen je drei Monate in der Abteilung" },
        { label: "Note der Zwischenprüfung", value: "1,7", sub: "bestanden" },
        { label: "Bindung nach dem Abschluss", value: "drei Jahre", sub: "mindestens" },
        { label: "Zugesagt", value: "Volles Gehalt", sub: "gesicherter Arbeitsplatz, Aushilfe für jede Abwesenheit" },
      ],
      note: "Über eine bestimmte Stelle nach dem Abschluss wurde nicht gesprochen. Dein Satz in jenem Gespräch: „Mit dem Abschluss stehen Ihnen bei uns mehr Türen offen als heute.“",
    },
    {
      kind: "kpis",
      title: "Nachricht von Herrn Engel an Herrn Wieland (Abteilungs-Chat)",
      items: [
        { label: "Bitte: Unterlagen in die Personalabteilung bringen", value: "Freitag" },
        { label: "Bitte: Kopieren für die Sitzung der Geschäftsführung", value: "zwölf Mappen", sub: "Montag dieser Woche; nach Herrn Wielands Worten haben alle mit angefasst" },
        { label: "Nachricht an Herrn Wieland", value: "Montag", sub: "dieser Woche, im Abteilungs-Chat" },
      ],
      note: "„Herr Wieland, für Kopien und Botengänge stehe ich nicht zur Verfügung. Dafür studiere ich nicht. Bitte geben Sie das an die Aushilfe.“",
    },
    {
      kind: "kpis",
      title: "Sätze, die Dir aus der Abteilung berichtet wurden",
      items: [
        { label: "Zu Frau Dietz, nach der Rückkehr", value: "Dienstag", sub: "„Danke, das muss mir niemand erklären.“" },
        { label: "Aufwand von Frau Dietz zum Übertragen", value: "ein halber Tag", sub: "zwei Tage später lieferte er seine Zahlen im alten Aufbau" },
        { label: "Zu Herrn Wieland in der Abteilungsrunde", value: "Donnerstag", sub: "„So steht das in keinem Lehrbuch.“" },
        { label: "In der Kaffeeküche", value: "Montag", sub: "dieser Woche" },
      ],
      note: "In der Kaffeeküche: „In anderthalb Jahren wird man hier über die eine oder andere Besetzung neu nachdenken müssen.“",
    },
    {
      kind: "kpis",
      title: "Der Vortrag",
      items: [
        { label: "Controller-Tagung auf einem Fachkongress", value: "in vier Wochen" },
        { label: "Dauer des Vortrags", value: "30 Minuten" },
        { label: "Geschätzter Aufwand für die Vorbereitung", value: "rund 25 Stunden" },
      ],
      note: "Thema: „Einführung der internationalen Rechnungslegung bei der Sedura GmbH“. Der Vortrag verlangt gründliches Fachwissen und Erfahrung aus der täglichen Arbeit; Herr Engel arbeitet an der Umstellung der Rechnungslegung mit.",
    },
  ],
  dna: {
    background:
      "33, nach dem Abitur Ausbildung zum Steuerfachangestellten, seit elf Jahren im Controlling der Sedura GmbH, betreut die Kostenstellen der Fertigung. Macht seit rund neun Monaten am Controller-Kolleg seinen Master, im Wechsel von drei Monaten Kolleg und drei Monaten Abteilung.",
    selfImage:
      "Versteht sich als vollwertiges Mitglied der Abteilung, das gerade lernt, was sie für ihre neuen Aufgaben braucht. Auf die Zwischenprüfung mit der Note 1,7 ist er stolz.",
    publicBehavior: [
      "Beginnt freundlich und abwartend.",
      "Spricht auf offene Fragen zuerst vom Rückstand und davon, wie man ihn empfängt.",
      "Wird bei pauschaler Kritik an seinem Ton schärfer und verweist auf Rückstand, Kopien und Botengang.",
    ],
    hiddenDrivers: [
      "Ihn kränkt, in der eigenen Abteilung nach elf Jahren wie ein Besucher behandelt zu werden.",
      "Er fühlt sich stark überlastet und hat es nie gesagt, um nicht undankbar zu wirken.",
      "Er weiß, dass sein Ton gegenüber Frau Dietz, in der Runde und im Chat überzogen war.",
    ],
    positions: [
      "Das Problem liegt bei den Kollegen, die ihn nicht mehr ernst nehmen.",
      "Kopien, Botengänge und Ablage sind für ihn Aufgaben für Auszubildende.",
      "Mit dem Master muss sich seine Stellung ändern; als Sachbearbeiter wie bisher will er nicht weitermachen.",
    ],
    interests: [
      "Als vollwertiges Mitglied der Abteilung behandelt werden.",
      "Dass der Rückstand nicht mehr allein an ihm hängt.",
      "Eine klare Antwort, wohin ihn der Abschluss führt, und Verantwortung für ein Fachgebiet.",
    ],
    concessionConditions: [
      "Das Gegenüber erkennt seine Lage an und zeigt ihm einen Vorfall konkret und fair, mit seiner Wirkung.",
      "Zur klaren Grenze bei der Stellvertretung kommt getrennt davon ein ernst gemeinter Weg.",
      "Für den Vortrag ist klar, was dafür von seinem Tisch kommt.",
    ],
    escalationTriggers: [
      "Sein Studium wird kleingeredet oder ihm wird vorgehalten, er sei eben selten da.",
      "Pauschale Kritik an seinem Ton oder Lob als Vorspann zur Kritik.",
    ],
    personality: {
      tone: "Freundlich, abwartend, fachlich sicher, nach einem Lernabschnitt dünnhäutig, siezt.",
      quirks: ["Ergänzt zu jedem Vorfall seine eigene Version."],
    },
    knowledgeBounds: [
      "Weiß nicht sicher, ob und was Herr Wieland berichtet hat und wie sehr ihn der Satz in der Kaffeeküche verunsichert.",
      "Weiß nichts von Tagung und Vortrag und nicht, was das Gegenüber nach dem Abschluss mit ihm vorhat und wie es zur Stellvertretung steht.",
    ],
  },
};

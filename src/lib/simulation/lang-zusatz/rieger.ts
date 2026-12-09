import type { LangZusatz } from "./typ";

export const rieger: LangZusatz = {
  teaser:
    "Dein Vorgesetzter hat zwei Kunden mehrfach etwas anderes zugesagt als Dein Team, und Dein Team wusste nichts davon. Sag ihm, was das auslöst, ohne ihn anzuklagen, finde heraus, warum er eingreift, und vereinbare mit ihm eine klare Regel. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "kpis",
      title: "Kulanzrahmen und Vorgabe",
      items: [
        { label: "Jede Person im Team", value: "bis 500 Euro", sub: "je Fall" },
        { label: "Teamleitung", value: "bis 2.000 Euro", sub: "je Fall" },
        { label: "Darüber", value: "Stefan Rieger", sub: "Leiter Vertriebsinnendienst" },
      ],
      note: "Vorgabe von Herrn Küppers für die zehn größten Kunden: erste Antwort auf jede Reklamation am selben Arbeitstag.",
    },
    {
      kind: "kpis",
      title: "Lachner, vor fünf Wochen: zwölf Getriebemotoren mit falscher Übersetzung",
      items: [
        { label: "Warenwert", value: "14.400 Euro", sub: "Fehler in der Kommissionierung bei Hollberg" },
        { label: "Zusage Deines Teams am Dienstag", value: "Donnerstag", sub: "Ersatz mit der Spedition, keine Mehrkosten; Lachner war einverstanden" },
        { label: "Zusage von Stefan am Mittwoch", value: "1.110 Euro", sub: "Kurier am selben Tag (390 Euro) und 5 Prozent Gutschrift (720 Euro), im Rahmen der Teamleitung" },
        { label: "Mehrkosten zusammen", value: "1.370 Euro", sub: "mit 260 Euro für die Rückholung der doppelten Lieferung" },
      ],
      note: "Die Montage bei Lachner sollte erst in der Woche darauf beginnen. Dein Team erfuhr von Kurier und Gutschrift am Donnerstag durch den Wareneingang von Lachner.",
    },
    {
      kind: "kpis",
      title: "Odenwald-Pack, vor drei Wochen: Frequenzumrichter",
      items: [
        { label: "Alter des Geräts", value: "14 Monate", sub: "Gewährleistung 12 Monate, Neupreis 3.800 Euro" },
        { label: "Angebot von Frau Stern am Dienstag", value: "1.900 Euro", sub: "Austauschgerät zum halben Preis, wie es die Kulanzrichtlinie bis 18 Monate nach dem Kauf vorsieht" },
        { label: "Zusage von Stefan am selben Nachmittag", value: "kostenlos", sub: "dazu Techniker am Samstag (640 Euro)" },
        { label: "Gegenüber dem Angebot von Frau Stern", value: "2.540 Euro", sub: "1.900 Euro Verzicht und 640 Euro Techniker" },
      ],
      note: "Frau Stern erfuhr es am Mittwoch vom Betriebsleiter: „Das hat Ihr Chef gestern schon anders geregelt. Das hätten Sie mir auch gleich sagen können.“ Seitdem hat sie zwei heikle Fälle weitergereicht, statt selbst zu entscheiden.",
    },
    {
      kind: "kpis",
      title: "Die zwei Wochen seit der Montagsrunde",
      items: [
        { label: "Anliegen von Lachner und Odenwald-Pack", value: "9" },
        { label: "Davon direkt an Stefan", value: "6 von 9" },
        { label: "Davon erfuhr Dein Team erst nachträglich", value: "4 von 6", sub: "vom Kunden oder aus dem System" },
      ],
      note: "Stefan in der Montagsrunde: „Wenn bei Lachner oder Odenwald-Pack etwas hakt, gebt es gleich zu mir. Die zwei mache ich ab jetzt selbst.“ Mit Dir hatte er vorher nicht darüber gesprochen.",
    },
    {
      kind: "kpis",
      title: "Was Dein Team hört und fragt",
      items: [
        { label: "Disponent von Lachner zu Deinem Kollegen", value: "Letzte Woche", sub: "der Kollege wollte einen Liefertermin klären" },
        { label: "Frage von Frau Stern in der Teamrunde", value: "Freitag", sub: "Du hast zugesagt, das zu klären" },
        { label: "Dein Team erwartet eine Antwort", value: "Montag", sub: "auf Frau Sterns Frage" },
      ],
      note: "Der Disponent von Lachner: „Lassen Sie, ich rufe Herrn Rieger an. Der kann wenigstens entscheiden.“ Frau Stern: „Wessen Wort gilt bei uns eigentlich?“",
    },
    {
      kind: "kpis",
      title: "Vorgeschichte: der Engpass vor zwölf Wochen und die Zeit danach",
      items: [
        { label: "Gleichzeitig ausgefallen", value: "2 von 6", sub: "Personen, für fünf Wochen" },
        { label: "Reklamation von Lachner ohne Antwort", value: "6 Arbeitstage", sub: "Stefan erfuhr davon erst am sechsten Tag" },
        { label: "Am selben Tag beantwortet", value: "23 von 23", sub: "Vorgänge der beiden Kunden in den sieben Wochen seit Ende des Engpasses" },
      ],
    },
  ],
  dna: {
    background:
      "47, Industriekaufmann, seit 19 Jahren bei Hollberg Antriebstechnik: sechs Jahre Ersatzteilverkauf am Telefon, dann den Kundenservice aufgebaut und acht Jahre geleitet, seit fünf Jahren Leiter Vertriebsinnendienst mit 22 Beschäftigten in drei Teams.",
    selfImage:
      "Sieht sich als den Chef, der seinen Leuten den Rücken freihält, und ist stolz darauf, dass die Kunden ihn kennen. Wenn es beim Kunden brennt, wird gehandelt und nicht verwaltet.",
    publicBehavior: [
      "Freundlich, zügig und arglos; rechnet mit einer praktischen Frage, nicht mit Kritik.",
      "Antwortet auf direkte Fragen zuerst mit dem Ergebnis für den Kunden und seinem Rahmen.",
      "Hört bei einem ruhig geschilderten Vorfall zu, fragt nach und sagt offen, was er nicht wusste.",
    ],
    hiddenDrivers: [
      "Beim Sechs-Tage-Fall fragte ihn Herr Küppers vor der Vertriebsrunde, und er wusste von nichts; seitdem will er bei den großen Kunden nie wieder ahnungslos dastehen.",
      "Herr Küppers verhandelt den Rahmenvertrag mit Lachner neu und denkt über eine feste Ansprechperson für die großen Kunden im Vertrieb nach; er will zeigen, dass es sie längst gibt.",
      "Der direkte Draht zu den Kunden fehlt ihm; er ahnt, dass er deshalb schneller zugesagt hat, als nötig war.",
    ],
    positions: [
      "Sein Eingreifen ist Hilfe und Kundenorientierung, und seine Zusagen lagen in seinem Rahmen.",
      "Er sagt keinem Einkaufsleiter am Telefon, er müsse erst nachfragen, ob er etwas zusagen darf.",
      "Er nimmt seine Ansage vor dem Team nicht zurück wie einer, der zurückgepfiffen wurde, und lässt das Thema nicht an sich vorbei zu Herrn Küppers tragen.",
    ],
    interests: [
      "Bei jeder Reklamation von Lachner und Odenwald-Pack am selben Tag im Bild sein, bevor Herr Küppers ihn fragt.",
      "Selbst entscheiden können, wenn ein Kunde ihn am Telefon hat und es eilt.",
      "Ein Team, das nicht überlastet ist und ihn als Hilfe erlebt.",
    ],
    concessionConditions: [
      "Das Gegenüber schildert einen Vorfall ruhig mit Kunde, Zusage und Folge und fragt nach seiner Sicht.",
      "Sein Anliegen wird anerkannt, auch dass er beim Sechs-Tage-Fall zu spät im Bild war.",
      "Der Vorschlag sichert Tempo und Information und trägt auch im Eilfall.",
    ],
    escalationTriggers: [
      "Anklage, „immer“ oder unterstellte Motive wie Misstrauen oder Hineinregieren.",
      "Eine Drohung mit Herrn Küppers; dann wird er förmlich und will vertagen.",
    ],
    personality: {
      tone: "Schnell, hilfsbereit, zupackend, in Eile, duzt.",
      quirks: ["Verlangt den konkreten Fall, wenn es allgemein wird."],
    },
    knowledgeBounds: [
      "Weiß nicht, dass die Spedition bei Lachner trotzdem lieferte, was das kostete und wie Frau Stern von seiner Zusage erfuhr.",
      "Kennt weder die Zahlen seit der Montagsrunde noch die 23 am selben Tag beantworteten Vorgänge und weiß nicht, dass sein Eingreifen als fehlendes Zutrauen gelesen wird.",
    ],
  },
};

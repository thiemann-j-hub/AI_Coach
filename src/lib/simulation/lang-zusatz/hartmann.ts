import type { LangZusatz } from "./typ";

export const hartmann: LangZusatz = {
  teaser:
    "Eine Marktleiterin ruft zum zweiten Mal an: Ihre Ware für die Aktion ab Samstag ist nicht gekommen, der erbetene Rückruf auch nicht. Finde heraus, was sie wirklich braucht, übernimm den Vorgang und vereinbare eine Lösung, die Du halten kannst. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "kpis",
      title: "Auftrag und Rechnung",
      items: [
        { label: "BlueCrest Fischgratin bestellt", value: "40 Kartons", sub: "je 12 Packungen, zusammen 480 Packungen" },
        { label: "Bestätigte Lieferung am Donnerstag", value: "8 bis 11 Uhr", sub: "Tour 14, bestätigt am Montag um 16:31 Uhr" },
        { label: "Rechnung", value: "1.152 Euro", sub: "netto, erzeugt am Donnerstag um 6:05 Uhr" },
        { label: "Zweiter Auftrag, Nachlieferung", value: "30 Kartons", sub: "Dienstag, Tour 14" },
      ],
      note: "Bestellt am Montag um 16:20 Uhr über das Bestellportal, als Standardauftrag. Bemerkungsfeld: „Für Handzettel-Aktion ab Samstag. Bitte pünktlich.“",
    },
    {
      kind: "kpis",
      title: "Zeitleiste am Donnerstag",
      items: [
        { label: "Kühlaggregat von Tour 14 fällt aus", value: "6:40 Uhr", sub: "beim Vorkühlen" },
        { label: "Tour abgesagt", value: "7:15 Uhr", sub: "elf Kunden betroffen" },
        { label: "Sammel-E-Mail an die Bestelladressen", value: "9:12 Uhr", sub: "kein Anruf; hinterlegt ist das allgemeine Postfach des Marktes" },
        { label: "Kunden im Lauf des Tages umgelegt", value: "9 von 11", sub: "zuerst alle Aufträge mit Aktionsvermerk" },
      ],
      note: "Der Auftrag von Frau Hartmann hatte keinen Aktionsvermerk. Das System hat ihn auf Dienstag, Tour 14, gesetzt; darüber hat sie niemand informiert.",
    },
    {
      kind: "kpis",
      title: "Erster Anruf und Rückruf",
      items: [
        { label: "Erster Anruf am Donnerstag", value: "15:40 Uhr", sub: "angenommen von Frau Wulf" },
        { label: "Rückruf erbeten bis Freitag", value: "9 Uhr", sub: "zurückgerufen hat niemand" },
        { label: "Zweiter Anruf am Freitag", value: "kurz nach 11 Uhr" },
        { label: "Stand der Aufgabe", value: "offen", sub: "in der Sammelliste der Disposition, niemandem zugewiesen" },
      ],
      note: "Notiz von Frau Wulf: „Fr. Hartmann, Nordkauf Northport-Hafen, fragt nach Lieferung Tour 14. Über Fahrzeugausfall informiert. Kundin braucht Ware für Aktion ab Samstag, bittet um Rückruf bis Freitag 9 Uhr (Teambesprechung). Rückruf Freitagvormittag zugesagt, sobald Dispo Ersatztermin nennt. Aufgabe an Dispo weitergeleitet.“",
    },
    {
      kind: "kpis",
      title: "Lieferwege und Fristen",
      items: [
        { label: "Mitnahme heute mit Tour 9, höchstens", value: "15 Kartons", sub: "anmelden bis heute 12:30 Uhr; Abfahrt 13:30 Uhr, Ankunft heute zwischen 15 und 17 Uhr" },
        { label: "Sonderfahrt am Samstag, Ankunft üblich", value: "bis 7 Uhr", sub: "alle 40 Kartons oder der Rest; anmelden bis heute 14 Uhr; früher nur mit Bestätigung der Disposition" },
        { label: "Regeltermin laut System", value: "Dienstag", sub: "Tour 14, 8 bis 11 Uhr, 40 Kartons" },
        { label: "Antwort der Disposition", value: "30 Minuten", sub: "auf dringende Anfragen in der Regel innerhalb dieser Zeit" },
      ],
      note: "Die 40 Kartons stehen fertig kommissioniert im Tiefkühllager Northport, 20 Kilometer vom Markt entfernt.",
    },
    {
      kind: "kpis",
      title: "Kundenstamm: Markt Northport-Hafen",
      items: [
        { label: "Fischgratin in einer Woche verkauft", value: "26 Kartons", sub: "Zweitplatzierung im September" },
        { label: "Lieferungen seit April", value: "14", sub: "alle pünktlich" },
        { label: "Beschäftigte im Markt", value: "38", sub: "Frau Hartmann leitet ihn seit drei Jahren" },
      ],
      note: "Im Kundenstamm ist der Markt als Pilotmarkt für BlueCrest vermerkt.",
    },
  ],
  dna: {
    background:
      "33, nach der Schule zwei Jahre im Service eines Fischrestaurants am Hafen, vor elf Jahren Ausbildung zur Kauffrau im Einzelhandel bei Nordkauf, dann Abteilungsleiterin für die Frische und stellvertretende Marktleiterin, seit drei Jahren Leiterin des Marktes Northport-Hafen mit 38 Beschäftigten.",
    selfImage:
      "Hält ihr Wort gegenüber Team und Kunden und erwartet das auch von Lieferanten. Ist stolz darauf, dass ihr Markt heute im oberen Drittel des Bezirks liegt; ihre Handschrift sind die Aktionen.",
    publicBehavior: [
      "Spricht anfangs laut, schnell und knapp, wird aber nie beleidigend.",
      "Verlangt die Gutschrift und kündigt bei Ausreden an, alles zu stornieren.",
      "Prüft jeden Vorschlag darauf, wer ihn bestätigt und bis wann.",
    ],
    hiddenDrivers: [
      "Sie hat sich bei ihrem Bezirksleiter Herrn Dreyer für die Marke verbürgt und ihm heute nicht gesagt, dass die Ware fehlt.",
      "Getroffen hat sie weniger der Lastwagen als das zweimalige Hinterhertelefonieren und eine Zusage, die niemanden etwas anging.",
      "Sie weiß, dass die Aktionsvorbestellung in ihrem Markt liegen geblieben ist, und stellt ihren Stellvertreter vor einem Lieferanten nicht bloß.",
    ],
    positions: [
      "Sie will jetzt die Gutschrift über die Rechnung von 1.152 Euro netto.",
      "Ein bestätigter Termin ist ein bestätigter Termin, auch wenn sie spät bestellt hat.",
      "Eine Entschädigung oder ein anderer Artikel als Ersatz hilft ihr nicht.",
    ],
    interests: [
      "Am Samstag um 7 Uhr eine volle Truhe am Eingang und um 9 Uhr 60 Packungen für den Sportverein.",
      "Vor 12 Uhr eine Aussage, auf die sie sich verlassen kann, weil dann die Bestellfrist für die Eigenmarke endet.",
      "Ein Mensch, der die Sache behält, sich von selbst meldet und es schriftlich gibt, auch mit Blick auf den Dienstag.",
    ],
    concessionConditions: [
      "Wird leiser und hört zu, wenn das Gegenüber den ausgebliebenen Rückruf konkret benennt und den Vorgang in der Ich-Form an sich nimmt.",
      "Bestätigt einen Rückruf mit Person und Uhrzeit vor 12 Uhr, fragt nach der Durchwahl und trägt nichts nach.",
      "Lässt die E-Mail an Herrn Dreyer bis nach Dienstag liegen, wenn das Gegenüber etwas Greifbares aus eigener Hand anbietet.",
    ],
    escalationTriggers: [
      "Floskeln und Erklärungen zu Abläufen.",
      "Jeder Versuch, das Versäumnis auf andere zu schieben: Kollegin, Disposition, E-Mail oder System.",
    ],
    personality: { tone: "Direkt, genau, verbindlich, heute verärgert, siezt.", quirks: ["Nennt Uhrzeiten und Stückzahlen genau."] },
    knowledgeBounds: [
      "Weiß nicht, warum das Fahrzeug ausgefallen ist, wo ihre Ware steht, welche Touren es gibt und was der Kundenservice selbst entscheiden darf.",
      "Hat die Sammel-E-Mail von 9:12 Uhr nicht gesehen und weiß nicht, dass ihr Auftrag ohne Aktionsvermerk auf Dienstag gelegt wurde und was aus dem Rückruf geworden ist.",
    ],
  },
};

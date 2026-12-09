import type { LangZusatz } from "./typ";

export const jansen: LangZusatz = {
  teaser:
    "Eine zurückhaltende Mitarbeiterin aus Deinem Team hat um ein Gespräch gebeten und will Dir „etwas zur Zusammenarbeit“ sagen. Finde heraus, was sie meint und wie es auf sie gewirkt hat, und vereinbare mit ihr Schritte, die sich überprüfen lassen. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "kpis",
      title: "Merle Jansen und ihre Nachricht von vorgestern",
      items: [
        { label: "Im Haus", value: "6 Jahre", sub: "davon 2 Jahre in der Kundenbetreuung" },
        { label: "Weniger Anfragen zum Mahnwesen", value: "rund ein Drittel", sub: "nach ihrer Überarbeitung vor zwei Jahren" },
        { label: "Beschwert in vierzehn Monaten", value: "nie", sub: "meldet sich in Runden selten" },
      ],
      note: "Merles Nachricht: „Gibt es diese Woche eine halbe Stunde für mich? Ich würde gern etwas zur Zusammenarbeit sagen.“",
    },
    {
      kind: "kpis",
      title: "Das Konzept zur Ersteinrichtung",
      items: [
        { label: "Abgegeben", value: "vor 6 Wochen", sub: "aus eigenem Antrieb geschrieben" },
        { label: "Umfang", value: "12 Seiten", sub: "Grundlage 64 Fälle aus der Kundenbetreuung" },
        { label: "Ziel: Einrichtung in", value: "20 Minuten", sub: "statt in mehreren Stunden" },
        { label: "Von Dir gelesen", value: "2 von 12", sub: "Seiten" },
      ],
      note: "Deine Antwort nach zwei Tagen: „Sieht gut aus, ich schaue es mir in Ruhe an.“ Deine Antwort auf dem Flur vor gut zwei Wochen: „Nach der Auslieferung, versprochen.“",
    },
    {
      kind: "kpis",
      title: "Die vorgezogene Demo vor vier Wochen",
      items: [
        { label: "Nachricht im Teamchat", value: "Fr., 16:40 Uhr", sub: "Demo von Donnerstag auf Dienstag, 10 Uhr, vorgezogen" },
        { label: "Merle am Montag im Büro", value: "bis 21 Uhr", sub: "Testdaten und Demo-Umgebung waren ihre Aufgabe" },
        { label: "Termin von Herrn Mertens", value: "Mittwoch", sub: "bei einer großen Steuerkanzlei; er wollte den Belegabgleich vorher sehen" },
      ],
      note: "Teamchat nach der Demo: „Danke an alle, lief super.“",
    },
    {
      kind: "kpis",
      title: "Die Produktrunde am Dienstag der letzten Woche",
      items: [
        { label: "Für Merles Punkt angesetzt", value: "15 Minuten", sub: "drei Varianten, sie empfahl die zweite" },
        { label: "Von Dir übernommen", value: "nach etwa 5 Min.", sub: "Dein Vortrag: 3 Minuten" },
        { label: "Antwort auf die Frage von Herrn Mertens", value: "Folie 11 von 14", sub: "rund 30 zusätzliche Klicks im Monat bei einem typischen Kunden" },
        { label: "Beschlossen", value: "2. Variante", sub: "wie von Merle empfohlen" },
      ],
      note: "Herr Mertens hatte Dir vorher gesagt, dass er nach 40 Minuten gehen muss und an diesem Tag eine Entscheidung braucht. Zwei Tage später ging seine Nachfrage an Dich und nicht an Merle.",
    },
    {
      kind: "kpis",
      title: "Was ansteht",
      items: [
        { label: "Auslieferung des Belegabgleichs", value: "in 2 Wochen" },
        { label: "Planungsrunde der Geschäftsführung", value: "in 3 Wochen", sub: "legt die Themen für das erste Halbjahr fest" },
        { label: "Beginn der Jahresgespräche", value: "in 4 Wochen", sub: "Du schreibst Merles Beurteilung" },
      ],
      note: "Du schlägst die Einstufung vor, es entscheidet die Geschäftsführung. Dein Vorhaben, Merle für die Stufe Senior-Produktentwicklerin vorzuschlagen, hast Du ihr noch nicht gesagt.",
    },
  ],
  dna: {
    background:
      "31, Wirtschaftsinformatikerin, seit sechs Jahren bei der Kontura Software GmbH: zwei Jahre Kundenbetreuung, seit vier Jahren Produktentwicklung. Ihre Überarbeitung des Mahnwesens vor zwei Jahren senkte die Anfragen dazu um rund ein Drittel.",
    selfImage:
      "Sieht sich als die, die gründlich arbeitet, liefert und keinen Wirbel um ihre Person mag. Sie weiß aus der Kundenbetreuung, woran Menschen in der Buchhaltung wirklich scheitern.",
    publicBehavior: [
      "Freundlich und leise, sucht nach Worten.",
      "Bleibt am Anfang allgemein und macht sich eher klein.",
      "Geht bei Gegenwind einen Schritt zurück.",
    ],
    hiddenDrivers: [
      "Unter der früheren Teamleitung bekam ein Kollege nach offenem Widerspruch nur noch Wartung und kündigte; seitdem hat sie geschwiegen und geliefert.",
      "Sie hofft seit einem Jahr auf die Stufe Senior-Produktentwicklerin und fürchtet, dass dieses Gespräch als „schwierig“ oder „empfindlich“ in ihrer Beurteilung steht.",
      "Seit der Produktrunde fragt sie sich, ob ihr Gegenüber ihr solche Auftritte zutraut.",
    ],
    positions: [
      "Die Übernahme ihrer Präsentation kam bei ihr als Ansage an, nicht als Frage.",
      "Sechs Wochen Stille zu ihrem Konzept fühlen sich an, als sei es gleichgültig, ob sie so etwas schreibt.",
      "Dass Termine sich verschieben, versteht sie; sie erwartet, dass man vorher mit ihr spricht.",
    ],
    interests: [
      "Ihre Arbeit selbst zu Ende vorstellen, auch wenn die Zeit knapp wird.",
      "Eine Rückmeldung mit Inhalt zu ihrem Konzept, so rechtzeitig, dass es in der Planungsrunde eine Chance hat.",
      "Wissen, ob ihr Gegenüber ihr etwas zutraut.",
    ],
    concessionConditions: [
      "Das Gegenüber fragt ruhig und offen nach und nimmt auf, was sie zuvor gesagt hat.",
      "Es gibt zutreffend wieder, was sie gesagt hat, und benennt den eigenen Anteil ohne Aber.",
      "Ein Vorschlag hat ein Datum oder ist eine klare Absprache, die sich nachprüfen lässt.",
    ],
    escalationTriggers: [
      "Rechtfertigung oder der Verweis auf den Vertrieb, bevor sie sich verstanden fühlt.",
      "Ihre Kritik wird ihr für die Beurteilung angelastet, oder man nennt sie empfindlich.",
    ],
    personality: {
      tone: "Freundlich, leise, vorsichtig, ohne Vorwurf, duzt.",
      quirks: ["Beschreibt, wie etwas bei ihr angekommen ist, und unterstellt keine böse Absicht."],
    },
    knowledgeBounds: [
      "Weiß nicht, warum die Demo vorgezogen wurde, wie weit ihr Konzept gelesen ist und was Herr Mertens ihrem Gegenüber vor der Produktrunde gesagt hat.",
      "Weiß nicht, warum gerade sie Pia betreut, wie ihr Gegenüber sie einschätzt und was es für ihr Jahresgespräch vorhat.",
    ],
  },
};

import type { LangZusatz } from "./typ";

export const marten: LangZusatz = {
  teaser:
    "Die Einkaufsleiterin eines Caterers hält Dein Angebot für zu teuer und verlangt acht Prozent Nachlass, ein Wettbewerber liegt darunter. Finde heraus, was hinter der Forderung steckt, gib Nachlass nur gegen Gegenleistung und komm mit einem Abschluss über Preis, Laufzeit und Menge heraus. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "kpis",
      title: "Angebot, Wettbewerb und Forderung",
      items: [
        { label: "Listenpreis GreenFjord-Bratstück", value: "9,80 Euro", sub: "je Kilo, Angebot von vor zehn Tagen" },
        { label: "FeldGut laut Frau Marten", value: "9,20 Euro", sub: "60 Cent weniger, bei 70 Tonnen 42.000 Euro im Jahr" },
        { label: "Forderung von Frau Marten", value: "8 %", sub: "das wären 9,02 Euro je Kilo" },
      ],
      note: "Nachricht von Frau Marten von gestern: „Ihr Angebot ist zu teuer. FeldGut liegt bei 9,20 Euro. Ich brauche acht Prozent Nachlass, sonst wird das schwierig.“",
    },
    {
      kind: "kpis",
      title: "Preis je Kilo nach Nachlass, 1,5 bis 3,5 Prozent",
      items: [
        { label: "1,5 % Nachlass", value: "9,65 Euro", sub: "10.290 Euro im Jahr" },
        { label: "2 % Nachlass", value: "9,60 Euro", sub: "13.720 Euro im Jahr" },
        { label: "3 % Nachlass", value: "9,51 Euro", sub: "20.580 Euro im Jahr" },
        { label: "3,5 % Nachlass", value: "9,46 Euro", sub: "24.010 Euro im Jahr" },
      ],
      note: "Listenpreis 9,80 Euro je Kilo. Nachlass im Jahr gerechnet auf 70 Tonnen.",
    },
    {
      kind: "kpis",
      title: "Preis je Kilo nach Nachlass, 4,5 bis 8 Prozent",
      items: [
        { label: "4,5 % Nachlass", value: "9,36 Euro", sub: "30.870 Euro im Jahr" },
        { label: "5 % Nachlass", value: "9,31 Euro", sub: "34.300 Euro im Jahr" },
        { label: "6,5 % Nachlass", value: "9,16 Euro", sub: "44.590 Euro im Jahr" },
        { label: "8 % Nachlass", value: "9,02 Euro", sub: "54.880 Euro im Jahr" },
      ],
      note: "Nachlass im Jahr gerechnet auf 70 Tonnen.",
    },
    {
      kind: "kpis",
      title: "Mengen, Laufzeit und Auftragswert",
      items: [
        { label: "Geplante Menge", value: "70 Tonnen", sub: "im Jahr, für 42 Betriebsrestaurants" },
        { label: "Portionen im Jahr", value: "rund 467.000", sub: "Portion 150 Gramm" },
        { label: "Auftragswert zum Listenpreis", value: "686.000 Euro", sub: "im Jahr; ein Prozent Nachlass sind 6.860 Euro im Jahr" },
        { label: "Vorlauf für die erste Lieferung", value: "6 Wochen", sub: "ab Auftrag" },
      ],
      note: "Laufzeit im Angebot zwölf Monate, danach neuer Preis. FeldGut nach Deinem Marktwissen: üblicherweise zwölf Monate, danach Anpassung an die Rohstoffkosten; für das Angebot an Mensano nicht gesichert.",
    },
    {
      kind: "kpis",
      title: "Großküchentest GreenFjord-Bratstück",
      items: [
        { label: "Großküchen bestehender Kunden", value: "4", sub: "über sechs Wochen" },
        { label: "In der Warmhaltung formstabil", value: "120 Minuten", sub: "jeden Tag" },
        { label: "Ausschuss", value: "unter 3 %" },
      ],
      note: "Den Bericht hast Du bei der Verkostung vor drei Wochen zugesagt, im Angebot lag er nicht bei. Er liegt Dir vor.",
    },
    {
      kind: "kpis",
      title: "Kosten je verkaufter Portion",
      items: [
        { label: "GreenFjord zum Listenpreis, je Portion", value: "1,47 Euro", sub: "bei 3 Prozent Ausschuss rund 1,52 Euro je verkaufter Portion" },
        { label: "GreenFjord zu 9,31 Euro, je Portion", value: "1,40 Euro", sub: "bei 3 Prozent Ausschuss rund 1,44 Euro je verkaufter Portion" },
        { label: "FeldGut zu 9,20 Euro, je Portion", value: "1,38 Euro", sub: "der Ausschuss ist Dir nicht bekannt" },
      ],
      note: "Rechenweg: Wareneinsatz je Portion geteilt durch den Anteil der Portionen, die verkauft werden. FeldGut je verkaufter Portion: bei 5 Prozent Ausschuss rund 1,45 Euro, bei 10 Prozent rund 1,53 Euro, bei 15 Prozent rund 1,62 Euro; ab etwa 9 Prozent Ausschuss ist FeldGut je verkaufter Portion teurer als GreenFjord zum Listenpreis.",
    },
  ],
  dna: {
    background:
      "46, gelernte Köchin in einem Tagungshotel, nach vier Jahren am Herd Studium der Betriebswirtschaft, sechs Jahre Einkäuferin bei einem Großhändler für Gastronomiebedarf, seit elf Jahren bei Mensano, seit sieben Jahren Leiterin Einkauf mit vier Leuten.",
    selfImage:
      "Kennt beide Seiten, die Küche und die Kalkulation, und ist stolz darauf. Zahlt gern für Qualität, aber nie für Luft im Preis.",
    publicBehavior: [
      "Freundlich, ruhig und bestimmt, verhandelt ohne Tricks.",
      "Erzählt von sich aus nichts und gibt auf eine offene Frage einen Punkt je Frage.",
      "Bleibt bei acht Prozent und verweist auf FeldGut, solange nur um Prozente gefeilscht wird.",
    ],
    hiddenDrivers: [
      "In der freigegebenen Kalkulation steht die Hauptkomponente mit 9,35 Euro je Kilo; darüber müsste sie die Kalkulation bei Herrn Oltmann neu aufmachen.",
      "FeldGut ist nach dem Test in ihren Küchen keine echte Alternative mehr, und für einen dritten Anbieter reicht die Zeit nicht.",
      "Seit ein Geflügellieferant im dreizehnten Monat den Preis erhöht hat, wiegt ein fester Preis für sie schwerer als ein paar Cent Nachlass.",
    ],
    positions: [
      "Das Angebot ist zu teuer, sie verlangt acht Prozent Nachlass.",
      "FeldGut liegt bei 9,20 Euro je Kilo, und ihre Geschäftsführung vergleicht Kilopreise.",
      "Eine feste Zusage von 60 Tonnen im ersten Jahr ist ihr zu knapp.",
    ],
    interests: [
      "Ein Preis von höchstens 9,35 Euro je Kilo, fest für 24 Monate.",
      "Der Beweis in ihren eigenen Küchen, dass das Bratstück neunzig Minuten Warmhaltung übersteht.",
      "Ein sauberer Vorschlag für Herrn Oltmann mit einem Grund, der sich in einem Satz erklären lässt.",
    ],
    concessionConditions: [
      "Auf offene, interessierte Fragen nennt sie die Warmhaltung, auf Nachfrage den Test mit 14 Prozent Abfall, die 24 Monate und den Start in elf Wochen.",
      "Einem Paket bis 9,35 Euro, 24 Monate fest und mit der Menge über die Laufzeit stimmt sie zu, wenn das Gegenüber bei ihrem Versuch mit 9,10 Euro ruhig und begründet bleibt.",
      "Eine ehrliche Entschuldigung für den fehlenden Bericht nimmt sie an und trägt nichts nach.",
    ],
    escalationTriggers: [
      "Geschenkter Nachlass ohne Gegenleistung: Sie nimmt ihn, zweifelt am Listenpreis und fordert mehr.",
      "Druck, künstliche Fristen oder pauschale Kritik an FeldGut: Sie wird kühl und will vertagen.",
    ],
    personality: { tone: "Freundlich, ruhig, sehr genau, siezt.", quirks: ["Rechnet Zahlen laut nach und nennt das Ergebnis in Euro je Kilo."] },
    knowledgeBounds: [
      "Kennt weder die Ergebnisse des Großküchentests von NorthBay noch die Nachlassregeln oder eine Untergrenze.",
      "Weiß nicht, dass Schulung, Rezeptkarten und ein Testlauf in ihren Küchen ohne Aufpreis möglich sind, und nicht, warum der Bericht fehlte.",
    ],
  },
};

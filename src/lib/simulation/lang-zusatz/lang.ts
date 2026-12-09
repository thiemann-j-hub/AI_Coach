import type { LangZusatz } from "./typ";

export const lang: LangZusatz = {
  teaser:
    "Viktor Lang war Dein Vorgesetzter und leitet heute als gleichgestellter Kollege das Nachbarwerk. Im gemeinsamen Projekt hält er sein Wissen zurück, und einen Mitarbeiter für Deine Schulungswoche hat er Dir abgelehnt; Du sollst klären, was zwischen Euch steht, und ihn doch dafür gewinnen. Ausführliche Übung mit ganzer Fallakte.",
  factVisuals: [
    {
      kind: "kpis",
      title: "Zwei Wege bei Halvik",
      items: [
        { label: "Viktor Lang im Haus", value: "11 Jahre", sub: "nach 4 Jahren Leitung des Werks Farsund" },
        { label: "Viktor Lang bis Brevik 2", value: "7 Jahre", sub: "Werksleiter dort seit 4 Jahren" },
        { label: "Du im Haus", value: "6 Jahre", sub: "nach 2 Jahren Betriebsassistenz in Brevik 2" },
        { label: "Du bis Brevik 1", value: "knapp 6 Jahre", sub: "Werksleitung dort seit 4 Monaten" },
      ],
      note: "Dir wurde zugetragen: Herr Lang soll gesagt haben, Du hättest Dich beim Vorstand in der Zentrale eingeschmeichelt, und Dich das „Lieblingskind“ des Vorstands genannt haben.",
    },
    {
      kind: "kpis",
      title: "Projekttreffen und Entscheidungssitzungen",
      items: [
        { label: "Schriftliche Bitten um Stellungnahme", value: "3", sub: "Antworten vor der Sitzung: 0" },
        { label: "Unterlage zur letzten Sitzung", value: "5 Tage", sub: "vorher verschickt; Sitzung vor zwei Wochen" },
        { label: "Einwände erst in der Sitzung", value: "3", sub: "von Herrn Lang" },
        { label: "Entscheidung vertagt um", value: "3 Wochen" },
      ],
      note: "Projekttreffen vor fünf Wochen: Der Projektleiter fragt Herrn Lang zweimal nach den Erfahrungen aus Brevik 2. Er antwortet nur: „Das lässt sich nicht einfach übertragen“, und trägt sonst nichts bei.",
    },
    {
      kind: "kpis",
      title: "Die Absage von Viktor Lang",
      items: [
        { label: "Deine schriftliche Bitte", value: "Mittwoch", sub: "letzter Woche, für fünf Arbeitstage" },
        { label: "Seine Absage", value: "Donnerstag", sub: "letzter Woche, in zwei Sätzen" },
      ],
      note: "Wortlaut: „Herr Novak ist in der angefragten Woche in Brevik 2 nicht abkömmlich. Ich bitte um Verständnis.“",
    },
    {
      kind: "kpis",
      title: "Dein Terminplan",
      items: [
        { label: "Schulung durch Jan Novak", value: "5 Arbeitstage", sub: "ab dem nächsten Montag" },
        { label: "Team von Dr. Aalberg", value: "7 Personen", sub: "davon 5 ohne Erfahrung mit TraceLine" },
        { label: "Umstellung aller Werke auf TraceLine", value: "in 6 Wochen" },
        { label: "Gemeinsames Audit", value: "in 14 Wochen" },
      ],
    },
  ],
  dna: {
    background:
      "48, Ingenieur, vor dem Studium Lehre in der Lebensmitteltechnik, seit elf Jahren bei Halvik Seafood. Nach vier Jahren Leiter des kleinen Werks Farsund, das er in drei Jahren in Ordnung brachte, seit vier Jahren Werksleiter Brevik 2.",
    selfImage:
      "Sieht sich als den, der ein Werk in Ordnung gebracht hat, das niemand haben wollte, und dessen Werk heute jede Zertifizierung besteht. Dass er nachprüft, was seine Leute melden, nennt er Sorgfalt.",
    publicBehavior: [
      "Förmlich, knapp und abwartend; lässt sein Gegenüber kommen.",
      "Antwortet auf direkte Fragen mit seiner Sicht und den sachlichen Gründen.",
      "Nimmt eine Würdigung mit konkretem Beispiel knapp an und übergeht allgemeines Lob.",
    ],
    hiddenDrivers: [
      "Ihn kränkt, von jemandem überholt worden zu sein, den er selbst geführt hat, und dass sein Urteil schon bei der ersten Beförderung nicht zählte.",
      "Er hält es für möglich, dass aus der Schulungswoche ein Wechsel wird und er seinen besten Mann für TraceLine verliert.",
      "Er weiß, dass ein Anruf vor der Sitzung genügt hätte und dass er im Projekttreffen geschwiegen hat, weil er seinem Gegenüber den Erfolg nicht gönnen wollte.",
    ],
    positions: [
      "Herr Novak ist in der angefragten Woche nicht abkömmlich, weil er ein Kundenaudit in Brevik 2 vorbereitet.",
      "Einwände gehören dorthin, wo entschieden und protokolliert wird; seine drei Einwände hält er weiter für richtig.",
      "Was sein Werk in Jahren erarbeitet hat, liefert er nicht ab, damit es ein anderer als eigene Idee vorträgt.",
    ],
    interests: [
      "Gefragt werden, bevor etwas fertig ist, und nicht danach.",
      "Ein erkennbarer Platz für seine Erfahrung im Projekt, sodass auch bei Herrn Thomsen ankommt, was aus Brevik 2 stammt.",
      "Anfragen an seine Leute kommen zuerst zu ihm, und sein Werk wird nicht zum Lieferanten des Nachbarwerks.",
    ],
    concessionConditions: [
      "Das Gegenüber spricht die Vorgeschichte selbst und ohne Vorwurf an und erkennt seine Erfahrung oder seine Lage erkennbar an.",
      "Ein Vorfall wird genau benannt, mit dem, was er bewirkt hat; dann bestreitet er ihn nicht und erklärt seine Sicht.",
      "Bei Herrn Novak: Rückkehr und Erreichbarkeit für Brevik 2 sind gesichert, und Anfragen an seine Leute kommen künftig zuerst zu ihm.",
    ],
    escalationTriggers: [
      "Er wird als Bremser hingestellt, oder ihm werden Neid oder gekränkte Eitelkeit unterstellt.",
      "Der Name von Herrn Thomsen fällt als Druckmittel, oder es wird an ihm vorbei über seine Leute verfügt.",
    ],
    personality: {
      tone: "Förmlich, sehr korrekt, verschlossen, siezt.",
      quirks: ["Prüft jeden konkreten Vorschlag darauf, was daran trägt und was fehlt."],
    },
    knowledgeBounds: [
      "Weiß nicht, dass sein Gegenüber von dem Satz mit dem „Lieblingskind“ gehört hat und dass Herr Novak sich dort entschuldigt hat.",
      "Weiß nicht, wie groß das Team von Dr. Aalberg ist, wofür Brevik 1 die Analysen braucht und wie eng der Terminplan dort ist.",
    ],
  },
};

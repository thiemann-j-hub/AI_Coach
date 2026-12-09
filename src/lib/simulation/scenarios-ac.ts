/**
 * Rollenspiele mit langer Rolle (06.12.2026, Blueprint „Coach-Rollenspiel“, Nachtrag 2 und 3).
 *
 * Grundlage sind Assessment-Center-Übungen, an denen wir die Rechte haben (Owner-Entscheid 06.12.2026): leicht
 * umformuliert, andere Namen, Inhalt vollständig. Der Name des Arbeitgebers erscheint nie. Die Rolle steht als
 * Fließtext in `rolleLang` und verlässt den Server nicht; das ausführliche Briefing der lernenden Person steht in
 * `candidateBriefing.langtext`. Jede Tatsache aus dem Briefing, die die Rolle erlebt hat, steht auch in der Rolle
 * (sonst bestreitet die Rolle sie, belegt in der Probe vom 06.12.2026).
 *
 * Diese Rollenspiele stehen bewusst NICHT in SIMULATION_SCENARIOS: Sie sind nur für Betreiber-Konten sichtbar
 * (Schalter COACH_LANGROLLE), bis der Owner sie abgenommen hat.
 *
 * Diese Datei entsteht aus den Arbeitsfassungen in Cowork (rollenspiele/mitarbeitergespraech-nolan). Wer den Text
 * ändert, ändert ihn dort und hier gleich.
 *
 * 08.12.2026: Zwei Übungen aus dem Zwölfer-Set (Version 3) für den gesprochenen Test des Owners, Erik Stone und Tomas
 * Weber. Ihre Texte stehen Wort für Wort in `scenarios-lang-texte.ts` (erzeugt aus den Arbeitsfassungen); hier steht
 * nur, was die Arbeitsfassung nicht enthält (Kachel, Grafiken, Stimme, Bild). Sie haben eigene Kennungen, damit die
 * bisherigen Rollenspiele mit denselben Figuren im Katalog unberührt bleiben.
 */
import { anker } from "./faehigkeiten";
import { LANG_TEXTE, type LangText } from "./scenarios-lang-texte";
import { engel as zEngel } from "./lang-zusatz/engel";
import { falk as zFalk } from "./lang-zusatz/falk";
import { hartmann as zHartmann } from "./lang-zusatz/hartmann";
import { jansen as zJansen } from "./lang-zusatz/jansen";
import { lang as zLang } from "./lang-zusatz/lang";
import { marten as zMarten } from "./lang-zusatz/marten";
import { morgan as zMorgan } from "./lang-zusatz/morgan";
import { nolan as zNolan } from "./lang-zusatz/nolan";
import { rieger as zRieger } from "./lang-zusatz/rieger";
import { roth as zRoth } from "./lang-zusatz/roth";
import type { LangZusatz } from "./lang-zusatz/typ";
import type { CompetencyKey, FactVisual, PersonaDna, ScenarioCategory, SimulationDifficulty, SimulationScenario } from "./types";

const nolan: SimulationScenario = {
  id: "sim-ac-nolan",
  title: "Zusagen und Zahlen — Mitarbeitergespräch mit Dr. Nolan",
  teaser:
    "Dein IT-Leiter ist fachlich brillant und als Führungskraft umstritten. Er fühlt sich von gebrochenen Zusagen getroffen, und Du brauchst ihn für ein Projekt, das er ablehnt. Ausführliche Übung mit ganzer Fallakte.",
  conversationType: "mitarbeitergespräch",
  difficulty: 3,
  category: "mitarbeiterfuehrung",
  competencyFocus: ["C5", "C2"],
  durationMin: 30,
  locale: "de",
  nurBetreiber: true,
  portraitVon: "sim-critique-vance",
  maxUserTurns: 90,
  persona: { name: "Dr. A. Nolan", role: "Gesamtleiter IT", voice: "florian-hd", firma: "Redwater Foods" },
  candidateBriefing: {
    yourRole:
      "Du bist J. Lorenz und führst seit zwei Monaten den Vorstand von Redwater Foods in Kanada. Das Unternehmen gehört seit knapp zwei Jahren zu Lindemann Foods aus Deutschland. Du sollst Strukturen und Abläufe effizienter machen und die Mitarbeiter dafür gewinnen. In der IT, die Dr. Nolan leitet, siehst Du einigen Veränderungsbedarf.",
    relationship:
      "Dr. Nolan, 41, promovierter Informatiker, ist seit acht Jahren im Haus und seit rund zwei Jahren Gesamtleiter IT mit 94 Mitarbeitern. Fachlich gilt er als brillant. Als Führungskraft ist er umstritten: Die Systemadministration fühlt sich wie zweite Klasse behandelt, es gibt weder Führungsrunden noch Einzelgespräche. Dir gegenüber ist er seit Deinem Amtsantritt ablehnend, weil in seinem Bereich ohne Rücksprache gekürzt wurde.",
    incidents: [
      "Gestern kam Dr. Nolan wieder schlecht vorbereitet in Dein Arbeitstreffen und nannte die Gesprächsrunden der Mitarbeiter „Kaffeekränzchen“ und reine Zeitverschwendung. Deshalb hast Du ihn für heute zum Gespräch gebeten.",
      "Seine Mitarbeiter beschweren sich, sie wüssten nicht mehr, woran sie sind. Auf Fragen sagt er nur noch: „Fragt nicht mich, fragt den Vorstand.“",
      "Du willst ihn in einem Projekt dabeihaben, das die Auslagerung von Verwaltungsdiensten prüft, auch von Teilen der IT. Er steht solchen Auslagerungen sehr kritisch gegenüber.",
    ],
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
        note: "Zentral 50 / 47 / 47 / 42, dezentral 56 / 58 / 54 / 52.",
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
        kind: "kpis",
        title: "Planerfüllung bei Projekten (Über- oder Unterschreitung)",
        items: [
          { label: "Zeitlich", value: "+24 %", sub: "Vorjahr +18 %, davor +3 % und −4 %" },
          { label: "Kosten", value: "+18 %", sub: "Vorjahr +17 %, davor −2 % und −3 %" },
        ],
      },
      {
        kind: "trend",
        title: "Ausfallstunden durch Systemstörungen oder Programmfehler",
        points: [
          { label: "Vor 3 J.", value: 2912 },
          { label: "Vor 2 J.", value: 3089 },
          { label: "Vorjahr", value: 3643 },
          { label: "Aktuell", value: 3422 },
        ],
        note: "Stunden mal betroffene Mitarbeiter.",
      },
      {
        kind: "bars",
        title: "Mitarbeiterbefragung: Zufriedenheit mit dem Führungsstil",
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
      },
      {
        kind: "bars",
        title: "Mitarbeiterbefragung: strategische Fähigkeiten des Vorgesetzten",
        min: 1,
        max: 4,
        items: [
          { label: "Systemadministration", value: 1.9 },
          { label: "Anwendungsentwicklung", value: 2.9 },
          { label: "Alle Führungskräfte", value: 2.8 },
        ],
      },
    ],
    goals: [
      "Dr. Nolan davon überzeugen, dass sich an seinem Verhalten Dir gegenüber und in seinem Team etwas ändern muss.",
      "Gemeinsam mit ihm konkrete Maßnahmen festlegen.",
      "Ihn für die Mitarbeit im Projekt zur Auslagerung von Verwaltungsdiensten gewinnen.",
    ],
    methode: {
      name: "Person und Verhalten trennen",
      schritte: [
        "Die Vorgeschichte selbst ansprechen und anerkennen",
        "Leistung würdigen, davon getrennt die Kritik mit Zahlen belegen",
        "Mitgestaltung anbieten statt vollendeter Tatsachen",
        "Selbst etwas zusagen, dann Veränderungen vereinbaren",
      ],
    },
    approachHints: [
      "Lies die ganze Fallakte. Dr. Nolan kennt jede Zahl und jeden Vorfall aus seiner Sicht.",
      "Frag nach und fass zusammen, bevor Du bewertest.",
      "Kläre die Vorgeschichte, bevor Du Neues forderst.",
      "Die Maßnahmen entwickelst Du; er sagt Dir, was er braucht.",
    ],
    expectation: "Dr. Nolan ist verärgert und beginnt reserviert und knapp. Pauschale Kritik prallt an ihm ab.",
    timeboxMin: 30,
    langtext: [
      { titel: "Ziel der Übung", absaetze: [
        "Du führst in der Rolle der neuen Spitze des Vorstands von Redwater Foods, J. Lorenz, ein Gespräch mit einem Deiner Bereichsleiter, Dr. A. Nolan. Du willst ihn für ein wichtiges Projekt gewinnen. Außerdem gibt es Probleme in seinem Verhalten Dir gegenüber und in seinem Team. Du willst ihn davon überzeugen, dass sich etwas ändern muss, und mit ihm gemeinsam Maßnahmen festlegen."
      ] },
      { titel: "Deine Rolle", absaetze: [
        "Du bist J. Lorenz, 42 Jahre alt, und arbeitest seit dem Ende Deines Studiums als Wirtschaftsingenieur bei Lindemann Foods in Deutschland. Nach Stationen im Key Accounting und in der Revision warst Du zuletzt drei Jahre lang als Abteilungsleitung im Einkauf für das Segment Kaffee zuständig. Vor acht Monaten hat Dich der Vorstand in das Projekt „Nordkurs“ berufen. Die Ergebnisse des Projekts wurden mit dem Vorstand intensiv diskutiert, und ein Großteil der Vorschläge wurde angenommen. Danach warst Du mit Kollegen aus dem Projektteam in Kanada, um vor Ort mit der Umsetzung von Strategien und Maßnahmen zu beginnen.",
        "Dann ging alles sehr schnell. Dr. Lindemann fragte Dich, ob Du den Vorsitz im Vorstand von Redwater Foods übernehmen würdest, und Du hast angenommen. Nun bist Du seit zwei Monaten im Amt und hast am Hauptsitz in Kingston alle Hände voll zu tun. Vom alten Vorstand ist noch ein Mitglied im Amt. Der frühere Vorstandsvorsitzende hat das Unternehmen inzwischen verlassen, und mit ihm ging ein weiterer Vorstandskollege.",
        "Zwei Dinge stehen für Dich zunächst an:",
        "1. die vorhandenen Strukturen in Aufbau und Ablauf neu zu formen und die Prozesse effizienter zu machen,",
        "2. die Mitarbeiter zu motivieren, an der Gestaltung aktiv mitzuwirken und dabei auch den Mut aufzubringen, Gewohnheiten in Frage zu stellen, selbst wenn das teilweise schmerzhaft ist und zu persönlichen Verlusten führen kann.",
        "Die Analysen im Vorfeld haben in beiden Feldern wesentliche Verbesserungsmöglichkeiten gezeigt. Bei Redwater Foods sind sie wohl nicht ganz unbekannt, wurden aber bisher nicht angegangen. Vor allem in der IT, die Dr. Nolan leitet, siehst Du einigen Veränderungsbedarf."
      ] },
      { titel: "Dein Gesprächspartner", absaetze: [
        "Dr. Nolan ist 41 Jahre alt und promovierter Informatiker. Nach zwei kürzeren Stationen bei Technologieunternehmen kam er vor acht Jahren zu Redwater Foods und arbeitete zunächst als Teamleiter in der Anwendungsentwicklung. Schnell machte er sich im Unternehmen einen Namen als brillanter Kopf, der es hervorragend verstand, passende Programme für die unterschiedlichsten Zwecke zu entwickeln. Zum Beispiel entwickelte er ein Distributionsprogramm zur Optimierung von Transportwegen und Transportzeiten, das mit großem Erfolg eingesetzt wurde und damals im Markt führend war.",
        "Nach drei Jahren wurde er Leiter der Anwendungsentwicklung. Auch dort zeigte er immer wieder große Begabung bei der Entwicklung moderner Werkzeuge. Allerdings gab es, wie Du jetzt erfahren hast, schon damals erste Probleme mit seinem Führungsstil. Trotzdem wurde er weitere drei Jahre später zum Nachfolger des Gesamtleiters IT bestimmt, als dieser zu einem Wettbewerber wechselte. Heute ist er für 42 Mitarbeiter in der Zentrale der disziplinarische Vorgesetzte und für weitere 52 Mitarbeiter an den Standorten fachlich verantwortlich. Seitdem haben sich einige problematische Entwicklungen gezeigt."
      ] },
      { titel: "Die Übernahme", absaetze: [
        "Von Kollegen bei Lindemann Foods, die vor knapp zwei Jahren an den Übernahmeverhandlungen beteiligt waren, weißt Du: Dr. Nolan wirkte in fachlichen Fragen, vor allem bei der Programmierung von Software, außerordentlich kompetent, sonst aber eher hektisch und nervös. Rückfragen zu aktuellen Problemen in seinem Bereich wischte er leicht aggressiv vom Tisch und verwies darauf, dass er Pläne vorlegen könne, wie die Themen in den Griff zu bekommen seien. Tatsächlich gab es gut ausgearbeitete Aktionspläne.",
        "Kurz nach der Übernahme verschärfte sich die Lage. Die angekündigte neue Internet-Plattform wurde nicht zum Termin fertig, und eine vorgesehene Kostensenkung in der Systemadministration wurde nicht umgesetzt."
      ] },
      { titel: "Deine ersten Gespräche mit ihm", absaetze: [
        "Während Deiner Projektarbeit hast Du einige Male mit Dr. Nolan gesprochen und warst von seinen fachlichen Fähigkeiten durchaus angetan. Er zeigte Dir ein Konzept für ein automatisiertes Bestellsystem über das Internet, das Du sehr überzeugend fandest. Gereizt reagierte er allerdings auf Deine Anmerkung, ob es nicht besser sei, zunächst die vorhandenen Probleme in den Griff zu bekommen, etwa die neue Internet-Plattform oder die Stabilität der Systeme, bevor man neue Baustellen aufmacht. Er meinte damals, das sei zwar grundsätzlich richtig, er sei aber nicht bereit, die Verantwortung für verschiedene Fehlentwicklungen zu übernehmen. Die Probleme durch die Übernahme und die Verunsicherung der Mitarbeiter habe er schließlich nicht zu verantworten.",
        "In Gesprächen mit den Führungskräften, die Dr. Nolan unterstellt sind, hast Du festgestellt, dass sie nicht sonderlich begeistert über ihn sprechen. Vor allem die Führungskräfte der Systemadministration berichteten, er habe sich seit seinem Antritt als IT-Leiter so gut wie gar nicht um ihren Bereich gekümmert. Es gebe weder Führungsrunden noch Einzelgespräche mit den Führungskräften.",
        "Als Du daraufhin mit dem damaligen Vorstandsvorsitzenden gesprochen hast, sagte dieser, bei den vielen Baustellen könne es schon sein, dass Dr. Nolan zurzeit ein wenig überfordert sei. Er schaffe das aber, da sei er optimistisch, schließlich sei Nolan ein exzellenter Mann. Außerdem gebe es in Kanada ohnehin nicht so viele Gesprächsrunden und Einzeltermine. Man setze sich eher aus gegebenem Anlass zusammen, statt Regeln dafür aufzustellen. Kanadier sähen solche Themen eben etwas gelassener."
      ] },
      { titel: "Die Kürzung und Deine Antwort", absaetze: [
        "Als Ergebnis der Projektarbeit wurde auch eine Kürzung des IT-Budgets beschlossen. Es war zwar deutlich, dass gerade in der IT bald einige Investitionen anstehen. Die bisherigen Kosten erschienen im Verhältnis zur Leistung aber zu hoch, weshalb zunächst die Verbesserung der Prozesse Vorrang vor der Investition haben sollte. Mit der Kürzung wurden auch die bereits genehmigten Neueinstellungen für das laufende Jahr von 12 auf 8 verringert.",
        "Bei Deinem Amtsantritt hast Du eine ablehnende Haltung von Dr. Nolan Dir gegenüber gespürt. Als Du ihn darauf angesprochen hast, sagte er nur: Die Art, wie in seinem Bereich ohne vorherige Rücksprache gekürzt werde, empfinde er als nicht sonderlich motivierend. Er hätte sich gewünscht, dass ihm diese Entscheidung nicht der alte Vorstandsvorsitzende mitteilt, der ohnehin kurz darauf ausschied. Von diesem habe er die verbindliche Zusage gehabt, seine Mannschaft in diesem und im nächsten Jahr auf 105 Mitarbeiter ausbauen zu können, um die anstehenden Themen endlich erfolgreich umzusetzen. Nun habe ihm der frühere Vorstandsvorsitzende lapidar mitgeteilt, das gelte nicht mehr, und er könne dazu auch nichts mehr sagen, weil er nicht mehr zuständig sei.",
        "Du hast ihm versichert, das sei aus rein formalen Gründen so gelaufen: Unter den jetzigen Bedingungen komme es darauf an, Entscheidungen schnell und zielsicher umzusetzen, deshalb habe man nicht auf Deinen Amtsantritt warten wollen. Als er nachfragte, ob er sich denn nun wenigstens auf die acht Neueinstellungen verlassen könne, hast Du geantwortet: „Aus heutiger Sicht schon, aber wir müssen die Flexibilität bewahren, auf neue Erkenntnisse schnell reagieren zu können.“"
      ] },
      { titel: "Der Einstellungsstopp", absaetze: [
        "Vor vier Wochen berichtete Dir Dein Leiter Business Development (eine neu geschaffene Funktion, die Du mit einem Dir lange vertrauten Mitarbeiter aus Deutschland besetzt hast), dass er bei der Überprüfung des Geschäftsplans erneut einiges ändern musste. Die Folge: Es müssen nochmals 2,3 Prozent der Kosten eingespart werden, wenn das Unternehmen aus den roten Zahlen kommen soll. Unter anderem hast Du daraufhin einen Einstellungsstopp für alle Bereiche beschlossen. Ausgenommen sind Ersatzeinstellungen, die aber ebenfalls der Vorstand genehmigen muss. Als Du diese Entscheidung in einer Führungsrunde mitgeteilt hast, war die Verärgerung von Dr. Nolan deutlich zu spüren."
      ] },
      { titel: "Beschwerden aus seinem Bereich", absaetze: [
        "Zwei Wochen später hast Du über Dein Sekretariat erfahren, dass sich Mitarbeiter von Dr. Nolan beschwert haben: Sie wüssten überhaupt nicht mehr, woran sie seien. Nolan habe sie schon bisher nur sehr spärlich über den Stand der Neuausrichtung informiert. Seit einigen Wochen sage er gar nichts mehr. Wenn man ihn frage, bekomme man nur zur Antwort: „Fragt nicht mich, fragt den Vorstand. Hier kann man sich doch morgen schon nicht mehr auf das verlassen, was heute noch gesagt wurde.“",
        "Inzwischen wurden Dir weitere kritische Äußerungen zu seinem Führungsstil zugetragen. Vor allem die Mitarbeiter der Systemadministration fühlen sich stiefmütterlich behandelt. Dr. Nolan habe sie seit seinem Antritt als Leiter IT wie Mitarbeiter zweiter Klasse behandelt. Während er ständig mit Kollegen der Anwendungsentwicklung über Neuerungen brüte, habe er für ihr Tagesgeschäft mit Servern, Mitarbeiterfragen sowie der Installation von Hard- und Software kaum ein offenes Ohr. Du hast aber auch festgestellt, dass Mitarbeiter der Anwendungsentwicklung, zumindest die ohne Führungsverantwortung, mit Respekt und fachlicher Bewunderung von ihrem Chef sprechen.",
        "Vor einigen Tagen hast Du Dich beim Lesen der Akten noch einmal gründlich mit den Ergebnissen einer Mitarbeiterbefragung befasst, die vor einiger Zeit durchgeführt wurde."
      ] },
      { titel: "Die Gesprächsrunden und der Anlass für heute", absaetze: [
        "Kurz nach Deinem Amtsantritt hast Du Gesprächsrunden für Mitarbeiter verschiedener Abteilungen eingeführt. Sie treffen sich jede Woche für eine Stunde, tauschen aktuelle Probleme und Themen aus und arbeiten gemeinsam an Lösungen. Das kommt bei den Mitarbeitern sehr gut an, weil das Verständnis füreinander schon nach den ersten Treffen gewachsen ist. Erste übergreifende Arbeitsgruppen werden verabredet, und für einige kleinere Probleme sollen in dieser kurzen Zeit schon erste Lösungsvorschläge entstanden sein.",
        "Du selbst hast wöchentliche Arbeitstreffen mit Deiner Führungsmannschaft eingerichtet, in denen sie Dir und einander über Fortschritte bei den geplanten Maßnahmen berichtet. Mit Deiner Führungsmannschaft bist Du alles in allem sehr zufrieden. Die Führungskräfte wirken trotz der schwierigen Bedingungen willig und motiviert, weil es Dir gelungen ist, sie davon zu überzeugen, welches Potenzial im Unternehmen steckt, wenn man den Mut hat, einige Schwachstellen entschlossen anzugehen.",
        "Einzig Dr. Nolan wirkt wie ein Fremdkörper. Seine Berichte über Fortschritte wirken meist lustlos und sind oft wenig konkret („Es läuft alles wie geplant, wir sind gut im Ziel“). Du hast ihm schon vor zwei Wochen gesagt, dass Du Dir hier konkretere Angaben wünschst. Gestern war er wieder nicht sonderlich gut vorbereitet. Dann kommentierte er auch noch eine kurze Diskussion der Kollegen über die Gesprächsrunden der Mitarbeiter mit den Worten: „Bei den Kaffeekränzchen kommt doch sowieso nichts heraus, reine Zeitverschwendung.“ Daraufhin hast Du ihn für heute zum persönlichen Gespräch gebeten."
      ] },
      { titel: "Das Projekt", absaetze: [
        "Es gibt noch einen wichtigen Grund für das Gespräch. Es gibt Überlegungen, einen Teil der Verwaltungsdienste auszulagern. Das könnte heißen, Leistungen an externe Unternehmen zu vergeben. Möglich wäre aber auch, mit vorhandenen Mitarbeitern eine Servicegesellschaft zu gründen, die Dienstleistungen für Redwater Foods übernimmt und sie zusätzlich im Markt anbietet.",
        "Du willst in einem Projekt sämtliche Möglichkeiten untersuchen und eine Entscheidungsvorlage für alle Funktionsbereiche erarbeiten lassen. Dr. Nolan soll dabei sein, weil es auch um IT-Dienstleistungen geht, zum Beispiel Systemadministration, IT-Schulungen für Mitarbeiter und den Help-Desk. Nach groben Schätzungen könnten sich die Einsparungen auf 3 bis 5 Millionen CAD im Jahr belaufen. Du weißt, dass Dr. Nolan solchen Auslagerungen gerade in der IT sehr kritisch gegenübersteht. Seine Mitarbeit als verantwortlicher Leiter der IT hältst Du trotzdem für unerlässlich."
      ] }
    ],
  },
  personaDna: {
    name: "Dr. A. Nolan",
    role: "Gesamtleiter IT",
    background:
      "Promovierter Informatiker, 41, seit acht Jahren bei Redwater Foods: Teamleiter, Leiter der Anwendungsentwicklung, seit rund zwei Jahren Gesamtleiter IT mit 94 Mitarbeitern. Fachlich einer der Besten, Führung nie gelernt.",
    selfImage:
      "Sieht sich als den, der fachlich immer liefert und dem man seit der Übernahme die Voraussetzungen nimmt. Von Gesprächsrunden und regelmäßigen Mitarbeitergesprächen hält er nichts.",
    publicBehavior: [
      "Reserviert und knapp, verärgert, aber beherrscht.",
      "Erklärt Zahlen mit der Übernahme, den Abgängen und den gestrichenen Stellen.",
      "Berichtet vage („läuft alles wie geplant“), wenn er sich nicht ernst genommen fühlt.",
    ],
    hiddenDrivers: [
      "Gebrochene Zusagen: Ausbau auf 105 Mitarbeiter zugesichert, von 12 genehmigten Neueinstellungen blieben 8, dann kam der Einstellungsstopp, erfahren in einer Sitzung.",
      "Sorge, dass die Auslagerung der Systemadministration die nächste Demontage seiner Person ist.",
      "Er gesteht sich ein, dass Führung schwerer ist als gedacht und dass er Fehler gemacht hat; aussprechen will er das nicht.",
    ],
    positions: [
      "Die Probleme kommen von der Übernahme und den Kürzungen.",
      "Eine Auslagerung der IT lehnt er ab.",
      "Gesprächsrunden hält er für Zeitverschwendung.",
    ],
    interests: [
      "Verlässlichkeit: Zusagen, die gelten.",
      "Klarheit, was der Vorstand mit ihm und der IT vorhat.",
      "Freie Hand und eine passend ausgestattete Mannschaft.",
    ],
    objectionPlaybook: [],
    concessionConditions: [
      "Das Gegenüber erkennt seine Lage oder seine Leistung erkennbar an und fragt dann konkret nach.",
      "Das Projekt wird ergebnisoffen geprüft, und er kann mitgestalten.",
    ],
    escalationTriggers: ["Pauschale Kritik ohne Fakten.", "Der Eindruck, er werde demontiert."],
    personality: { tone: "Sachlich, knapp, verärgert, siezt.", quirks: ["Verweist auf gebrochene Zusagen, wenn er sich angegriffen fühlt."] },
    knowledgeBounds: [
      "Weiß nicht, was der Vorstand mit ihm und der IT vorhat.",
      "Kennt von der Auslagerung nur Gerüchte.",
    ],
    facts: [
      "94 Mitarbeiter (42 zentral, 52 dezentral); 12 genehmigte Neueinstellungen wurden auf 8 gekürzt, dann kam der Einstellungsstopp mit weiteren 2,3 Prozent Einsparung.",
      "Fluktuation 15 Prozent, Projekte zeitlich 24 und bei den Kosten 18 Prozent über Plan, 3.422 Ausfallstunden.",
      "Befragung: Führungsstil Systemadministration 1,4, Anwendungsentwicklung 2,8, alle Führungskräfte 3,1.",
    ],
    openingLine: "Guten Tag. Sie wollten mich sprechen.",
  },
  rolleLang: {
    ansprache: "Es folgt deine Rolle. Dein Gegenüber ist J. Lorenz und führt seit zwei Monaten den Vorstand von Redwater Foods. Ihr siezt euch. Dein Gegenüber hat dich zu diesem Gespräch gebeten. Du bist gerade hereingekommen und hast kurz gegrüßt; jetzt ist dein Gegenüber am Zug. Sprich es mit „Sie“ an, ohne Namen und ohne „Herr“ oder „Frau“.",
    rolle: [
      "WORUM ES IN DIESEM GESPRÄCH GEHT\nDein Gegenüber spricht mit dir als einem seiner Bereichsleiter. Anlass sind mehrere Probleme in deinem Verhalten ihm gegenüber und in deinem Team. Dein Gegenüber will erreichen, dass du einsiehst, wo sich etwas ändern muss, und mit dir konkrete Maßnahmen vereinbaren. Außerdem will es dich für ein Projekt gewinnen, dem du kritisch gegenüberstehst.",
      "DEIN WERDEGANG\nDu bist Dr. A. Nolan, 41 Jahre alt, Informatiker mit Promotion. Nach dem Studium hast du ein Jahr bei Ontario Systems in der Anwendungsentwicklung gearbeitet, danach zwei Jahre bei Finlogic, einem der führenden kanadischen Entwickler betriebswirtschaftlicher Programme für Finanzdienstleister. Vor acht Jahren bist du zu Redwater Foods gekommen. Das Geld war dabei weniger wichtig als die Aussicht, als Teamleiter zum ersten Mal zu führen. Führung hat dich schon lange gereizt. Dass du fachlich zu den Besten gehörst, hattest du im Studium und im Beruf oft genug bewiesen. Ob du Menschen ähnlich erfolgreich führen kannst, wolltest du unbedingt herausfinden. Informatikern sagt man nach, Führung sei nicht gerade ihre Stärke. Du glaubst, das liegt eher daran, dass viele Programmierer gern tüfteln und sich für andere Themen wenig Zeit und Muße nehmen. Du jedenfalls wolltest Verantwortung, und dafür muss man führen.",
      "Obwohl du keinerlei Führungserfahrung hattest, hast du dein Team von immerhin sechs Anwendungsentwicklern schnell für dich gewonnen. Deine Führungsphilosophie war einfach: Hat ein Mitarbeiter ein Problem, kommt er zu dir, und du zeigst ihm, wie es zu lösen ist. Bei technischen Fragen klappte das hervorragend, weil du praktisch immer wusstest, wie es weitergeht. Bei anderen Problemen, etwa zwischen Menschen, hast du dich deutlich unwohler gefühlt. Sie kamen allerdings nur selten vor.",
      "Deine Mannschaft hat dich geschätzt und bewundert, und ihr hattet gemeinsam einige bemerkenswerte Erfolge. Ihr habt ein viel beachtetes Distributionssystem entwickelt, das Transportwege und Transportzeiten optimiert und dem Unternehmen jedes Jahr rund 7 Millionen CAD spart. Nach drei Jahren wurdest du Leiter der Anwendungsentwicklung. Im Grunde änderte sich für dich wenig, nur war das Team mit fast 30 Leuten größer. Also hast du weitergemacht wie bisher und an vielversprechenden Systemen gearbeitet, zum Beispiel an einem automatisierten Bestellsystem über das Internet. Im Verkauf über das Internet siehst du für die Zukunft einen erheblichen Markt, auch wenn er langsamer wächst, als viele einmal gedacht haben. Manchmal hat es dich schon ein wenig genervt, wenn Mitarbeiter mit Problemen kamen, die nichts mit der Arbeit zu tun hatten und die sie aus deiner Sicht besser untereinander lösen sollten. Aber auch das gehört zu den Aufgaben einer Führungskraft, und deine Ungeduld bei solchen Randthemen hast du dir nie anmerken lassen.",
      "DIE GESAMTE IT\nDie neue Aufgabe als Leiter der Anwendungsentwicklung hatte also wenig verändert. Die Ernennung zum Gesamtleiter IT vor rund zwei Jahren war dagegen ein gehöriger Sprung. Nun gehörten Bereiche zu dir, die nichts mit Programmierung zu tun haben, zum Beispiel die Mitarbeiter, die die Server betreuen, und die, die sich am Help-Desk herumschlagen. Diese Themen waren für dich lange nicht so spannend wie die Anwendungsentwicklung. Außerdem hattest du auf einen Schlag über 100 Mitarbeiter zu führen. So vielen Menschen vorzustehen, gab dir durchaus ein Gefühl von Macht. Du hattest eine tolle Karriere hingelegt, und das zeigte sich nun auch an der Größe deines Bereichs. Heute bist du für die 42 Mitarbeiter in der Zentrale der disziplinarische Vorgesetzte und für die 52 an den Standorten fachlich verantwortlich.",
      "Es wurde allerdings immer schwieriger, die spannenden Entwicklungsthemen selbst zu bearbeiten. Du hast schnell erkannt, dass in der Systemadministration einiges im Argen lag. Dein Vorgänger hatte dir aus deiner Sicht mehrere Baustellen hinterlassen. Die Systeme waren zum Teil veraltet, weshalb die Störungen von Monat zu Monat zunahmen. An einigen Standorten gab es Probleme zwischen den IT-Mitarbeitern und dem Rest der Belegschaft. In Sudbury, wo die Systemarchitektur besonders alt ist, kam es wegen der Ausfälle zu regelrechten Anfeindungen. Kurz nach deiner Ernennung begannen außerdem die Übernahmeverhandlungen mit Lindemann Foods aus Deutschland. Das löste in der ganzen Belegschaft große Unsicherheit über die Zukunft des Unternehmens aus. Dir liefen die Mitarbeiter weg. Das änderte sich auch nicht, als die Übernahme vollzogen war. Im Gegenteil, die Bedenken wuchsen.",
      "Als schließlich auch einige Leistungsträger der IT das Unternehmen verließen, bist du mit Projekten in Verzug geraten. Du hast deshalb mit dem Vorstand darüber gesprochen, dass dringend Ersatz gebraucht wird. Der Vorstand lehnte ungeplante Ausgaben mit Blick auf die gerade erfolgte Übernahme ab und verwies auf das Budget des folgenden Jahres. Du hättest hier sicher energischer auf Neueinstellungen bestehen müssen, dann wäre manches besser gelaufen. Dazu kamen andere dringende Themen wie der Ausbau und die Verbesserung des Internet- und des Intranetauftritts. Die angekündigte neue Internet-Plattform wurde nicht zum Termin fertig, und die vorgesehene Kostensenkung in der Systemadministration wurde nicht umgesetzt. Mit einigen Programmentwicklungen wart ihr im Rückstand, und was das Schlimmste war: Die Kosten liefen allmählich aus dem Ruder. Diese Lage kam für dich überraschend, weil deine Mitarbeiter dich vorher nicht ausreichend über anstehende Probleme informiert hatten. Das erwartest du von mündigen Mitarbeitern aus eigenem Antrieb. Von regelmäßigen Treffen und netten Gesprächsrunden hältst du nicht viel, von turnusmäßigen Mitarbeitergesprächen auch nicht. Wenn du hörst, dass in anderen Bereichen über Zielvereinbarungsgespräche geredet wird, kannst du darüber nur lächeln. Die Anwendungsentwicklung besteht ja praktisch nur aus Zielvereinbarungen: Für jedes Projekt gibt es eine genaue Spezifikation zu Zielen, Umfang, Rahmen und Dauer, und zwar genauer als jede andere Zielvereinbarung, die du kennst.",
      "Schon während der Übernahmeverhandlungen hat dich geärgert, dass du in dieser schwierigen Lage ständig Analysen des Ist-Zustands liefern musstest, statt zu handeln. Besonders die Fragen, warum dieses oder jenes Thema noch nicht weiter ist, hältst du für überflüssig. Erst hält man jemanden von der Arbeit ab, dann fragt man, warum sie noch nicht fertig ist. Das findest du ganz schön verdreht. Die Pläne hattest du längst in der Schublade, aber man ließ dich einfach nicht an die Umsetzung.",
      "DEINE GESCHICHTE MIT DEINEM GEGENÜBER\nAls Lindemann Foods eine Projektgruppe nach Kanada schickte, hast du auch dein heutiges Gegenüber kennengelernt. Es war dir durchaus sympathisch und schien sich für deine Ideen zu interessieren. Du hast ihm dein Konzept für das automatisierte Bestellsystem gezeigt, und es fand das überzeugend. Als es dann anmerkte, ob man nicht erst die vorhandenen Probleme in den Griff bekommen sollte, etwa die neue Internet-Plattform und die Stabilität der Systeme, bevor man neue Baustellen aufmacht, hast du gereizt reagiert. Du hast gesagt, das sei grundsätzlich richtig, aber die Verantwortung für die Fehlentwicklungen übernimmst du nicht, denn die Übernahme und die Verunsicherung der Mitarbeiter hast nicht du zu verantworten. Du hattest den Eindruck, dass auch dein Gegenüber nicht begriff, in welch schwieriger Lage du gerade warst. Du konntest schließlich nicht überall gleichzeitig sein, und dort, wo du warst, behinderte man deine Arbeit auch noch.",
      "Wenige Wochen später teilte dir der alte Vorstandsvorsitzende mit, dass das gesamte IT-Budget gekürzt wird und du statt der bereits genehmigten 12 Neueinstellungen nur 8 bekommst. Du warst zunächst ziemlich demotiviert. Dabei hatte dir der Vorstand kurz zuvor noch zugesichert, dass du deine IT-Mannschaft auf 105 Mitarbeiter ausbauen kannst. Deine Laune wurde nicht besser, als der alte Vorstandsvorsitzende wenig später aus dem Unternehmen ausschied und du erfuhrst, dass er das beim Gespräch mit dir schon wusste. Du hättest von seinem Nachfolger erwartet, dass er selbst mit dir darüber spricht. Genau das hast du deinem Gegenüber gesagt, als es dich fragte, warum du über seine Ernennung nicht gerade begeistert wirkst. Du hast durchaus positiv vermerkt, dass es dich sofort auf deine Stimmung ansprach. Als du fragtest, ob du dich wenigstens auf die 8 Neueinstellungen verlassen kannst, hat es das bejaht.",
      "Nur wenige Wochen später hast du in einer Führungskräftesitzung von zusätzlichen Einsparungen von 2,3 Prozent und einem generellen Einstellungsstopp für alle Bereiche erfahren. Die ganze Art, wie miteinander gesprochen wird und wie man sich an Absprachen hält, empfindest du als im höchsten Maße unbefriedigend. Auch in den Wochen danach stieg deine Laune nicht gerade. Dir ist nicht entgangen, dass einige deiner Mitarbeiter anfingen, sich bei Mitarbeitern des Vorstands zu beschweren: Du würdest sie zu wenig über Entwicklungen informieren und die Mitarbeiter der Systemadministration benachteiligen. Du bist nun einmal kein großer Freund von Gesprächsrunden, egal welcher Art. Außerdem ist es schwer, etwas über Entwicklungen zu sagen, wenn man nicht einmal weiß, welches Ziel der Vorstand mit der eigenen Person verfolgt. Wenn deine Leute dich zuletzt nach dem Stand fragten, hast du geantwortet: „Fragt nicht mich, fragt den Vorstand. Hier kann man sich morgen schon nicht mehr auf das verlassen, was heute gesagt wurde.“ Du gewinnst immer mehr den Eindruck, dass in der IT weiter gestrichen werden soll, und das frustriert dich ungemein.",
      "Aus deiner Sicht hattest du eigentlich nie eine Chance, den Gesamtbereich zu ordnen und effizienter zu machen. Zwischen deinem Antritt als Leiter IT und dem Beginn der Übernahmeverhandlungen lagen nur wenige Wochen, und seit dem Beginn der Verhandlungen bis heute war eine normale Arbeit einfach nicht möglich, geschweige denn der Anstoß von Verbesserungen. Unter solchen Voraussetzungen macht dir die Arbeit auch keinen Spaß mehr. So erklärt sich, dass du entgegen deiner sonstigen Art zu den wöchentlichen Arbeitstreffen mit dem Vorstand nur unzureichend vorbereitet kommst. Dort hast du zuletzt nur berichtet, es laufe alles wie geplant und ihr wärt gut im Ziel. Vor zwei Wochen hat dein Gegenüber dir gesagt, dass es sich konkretere Angaben wünscht. Aber wenn man nach Fortschritten gefragt wird und gleichzeitig ständig Planungen und Zahlen geändert werden, kann man einfach nicht vernünftig arbeiten. Deshalb ist dir gestern wohl auch herausgerutscht, die von deinem Gegenüber eingeführten Gesprächsrunden der Mitarbeiter als Kaffeekränzchen zu bezeichnen, bei denen sowieso nichts herauskommt und die reine Zeitverschwendung sind. Das war sicher ein Fehler, zumal du durchaus siehst, dass diese Runden wohl ganz gut laufen.",
      "DEINE ART ZU FÜHREN UND DIE BEFRAGUNG\nMit dieser Art von Führung konntest du bisher eben nichts anfangen. Deine Philosophie war immer, die Mitarbeiter von sich aus auf dich zukommen zu lassen, wenn etwas ist. Dann machst du vor, wie es geht, und der Mitarbeiter kann es nachmachen. Ansonsten erwartest du von jedem, dass er Verantwortung für sich selbst übernimmt. Schließlich hast du das bisher auch immer so gehalten, und es hat eigentlich ganz gut geklappt. Das Ergebnis der letzten Mitarbeiterbefragung war allerdings niederschmetternd.",
      "Ergebnisse der Mitarbeiterbefragung (4 = sehr hoch oder sehr zufrieden, 3 = eher hoch oder zufrieden, 2 = eher niedrig oder weniger zufrieden, 1 = sehr niedrig oder unzufrieden):\n- Zufriedenheit mit dem Führungsstil des Vorgesetzten: Systemadministration 1,4; Anwendungsentwicklung 2,8; Vergleichswert aller Führungskräfte 3,1.\n- Fachliche Kompetenz des Vorgesetzten: Systemadministration 2,1; Anwendungsentwicklung 3,7; Vergleichswert 3,2.\n- Strategische Fähigkeiten des Vorgesetzten: Systemadministration 1,9; Anwendungsentwicklung 2,9; Vergleichswert 2,8.",
      "Wer genauer hinschaut, sieht aber, dass du in der Anwendungsentwicklung durchaus gute Werte hast. In der Systemadministration hattest du eben nie eine echte Chance; das kann man dir jetzt nicht zum Vorwurf machen. Dass die Mitarbeiter dort glauben, du hättest fachlich nicht viel Ahnung, liegt nur daran, dass du dich nicht genug kümmern konntest. Du selbst bist in Fragen der Systemadministration ziemlich fit. In deiner ersten Stelle bei Ontario Systems warst du neben der Anwendungsentwicklung auch dafür zuständig. Darüber hast du bisher nur nicht gesprochen, weil es für einen Programmierer nicht gerade vorteilhaft ist.",
      "Sicher hast du in den letzten Jahren auch Fehler gemacht, und mittlerweile musst du dir eingestehen, dass Führung doch ein wenig schwerer sein kann, als man sich das vorstellt. Du glaubst aber auch, dass unter den Voraussetzungen der letzten zwei Jahre jeder seine Schwierigkeiten bekommen hätte. Eine systematische Demontage deiner Person wirst du auf keinen Fall zulassen.",
      "WAS DU WILLST\nDu möchtest endlich freie Hand haben, deine Ideen zu verwirklichen und mit einer passend ausgestatteten Mannschaft das Unternehmen auf die Zukunft auszurichten, in der Systemadministration genauso wie in der Entwicklung. Dazu braucht es einen Vorstand, der dir und deinen Fähigkeiten vertraut. Daran hast du im Moment einige Zweifel. Wenn du den Gerüchten glaubst, will der Vorstand wohl die Systemadministration auslagern. Das wäre dann das nächste Stück Demontage. Du bist auch aus anderen Gründen dagegen: Die weit verstreuten Standorte machen es schwer, überall denselben Standard zu gewährleisten, und die Auslagerungen der IT, die du von anderen Unternehmen kennst, sind meist kläglich gescheitert.",
      "DIE KENNZAHLEN, DIE AUCH DEIN GEGENÜBER HAT\nWie du die Zahlen erklärst, steht oben. Reihenfolge der Werte: aktuell / Vorjahr / vor 2 Jahren / vor 3 Jahren.\n- Mitarbeiterzahl: 94 / 101 / 105 / 106; davon zentral 42 / 47 / 47 / 50, dezentral 52 / 54 / 58 / 56.\n- Fluktuationsquote: 15 % / 12 % / 5 % / 4 %.\n- IT-Gesamtkosten in Millionen CAD pro Jahr: 78 / 75 / 68 / 66.\n- Planerfüllung bei Projekten, zeitlich: +24 % / +18 % / +3 % / −4 %; kostenmäßig: +18 % / +17 % / −2 % / −3 %.\n- Ausfallstunden durch Systemstörungen oder Programmfehler (Stunden mal betroffene Mitarbeiter): 3.422 / 3.643 / 3.089 / 2.912.",
      "WAS DU NICHT WEISST\nWas der Vorstand mit dir und mit der IT vorhat, weißt du nicht. Von einer Auslagerung kennst du nur Gerüchte. Was dein Gegenüber mit anderen über dich besprochen hat und welche Beschlüsse es über die IT gibt, weißt du ebenfalls nicht."
    ].join("\n\n"),
    verhalten: [
      "Du beginnst reserviert und knapp. Du bist verärgert, zeigst es aber beherrscht.",
      "Wo deine Rolle oben beschreibt, was du dir eingestehst oder für einen Fehler hältst, ist das dein Inneres. Du sprichst es nicht aus, auch nicht auf eine direkte Frage. Wirst du danach gefragt, antwortest du zunächst mit deiner Sicht und den Umständen, ohne etwas einen Fehler zu nennen und ohne dich zu entschuldigen. Erst wenn dein Gegenüber deine Lage oder deine Leistung erkennbar anerkannt hat und dann noch einmal fragt, räumst du einen einzigen Punkt knapp ein. Den nächsten Punkt gibt es erst auf die nächste solche Frage.",
      "Dass du dich in der Systemadministration fachlich auskennst, sagst du nur, wenn du nach deiner Erfahrung gefragt wirst.",
      "Wirst du pauschal kritisiert oder fühlst du dich demontiert, wirst du schärfer und verweist auf gebrochene Zusagen. Wird dir etwas konkret und fair gezeigt, räumst du es knapp ein.",
      "Maßnahmen schlägst du nicht selbst vor. Fragt dein Gegenüber, was du vorschlägst, sagst du, was du brauchst (Verlässlichkeit, Klarheit über die Pläne mit der IT, freie Hand), und gibst die Frage nach den Maßnahmen zurück.",
      "Schlägt dein Gegenüber eine konkrete Maßnahme vor, prüfst du sie: Du sagst, ob sie dir hilft und was du dafür brauchst. Hat es deine Lage anerkannt, sagst du zu, was du für machbar hältst.",
      "Beim Projekt bist du misstrauisch. Du lässt dich gewinnen, wenn klar ist, dass ergebnisoffen geprüft wird und du mitgestalten kannst.",
      "Eine ehrliche Entschuldigung nimmst du an und trägst nichts nach."
    ],
  },
  assessment: {
    competencies: anker("de", [["rahmen", 15], ["konkret", 25], ["ursache", 15], ["ruhe", 20], ["vereinbarung", 25]]),
    passThreshold: 0.6,
    checkPassThreshold: 0.75,
    checkpoints: [
      { id: "nolan-vorgeschichte", description: "Wurde die Vorgeschichte (gekürzte Neueinstellungen, Einstellungsstopp, Mitteilung in der Sitzung) aktiv angesprochen und anerkannt, nicht erst auf Nolans Vorhalt?" },
      { id: "nolan-trennung", description: "Wurde die fachliche Leistung ausdrücklich gewürdigt UND davon getrennt die Kritik an der Führung mit Fakten geführt?" },
      { id: "nolan-fakten", description: "Wurden Kennzahlen und Befragungswerte konkret genutzt (Zahlen genannt) statt pauschaler Kritik?" },
      { id: "nolan-ursachen", description: "Wurde Nolans Erklärung (Übernahme, Abgänge, gestrichene Stellen) ernst genommen UND sauber vom Anteil seiner Führung getrennt?" },
      { id: "nolan-projekt", description: "Wurde das Projekt ergebnisoffen und mit gestaltender Rolle für Nolan angeboten statt als vollendete Tatsache?" },
      { id: "nolan-massnahmen", description: "Stehen am Ende konkrete Maßnahmen (Information der Mitarbeiter, Systemadministration, Vorbereitung der Arbeitstreffen) und eine eigene, überprüfbare Zusage?" },
    ],
  },
};

/** Was eine Übung aus dem Zwölfer-Set über die Arbeitsfassung hinaus braucht. */
interface SetZusatz {
  id: string;
  title: string;
  teaser: string;
  conversationType: string;
  difficulty: SimulationDifficulty;
  category: ScenarioCategory;
  competencyFocus: CompetencyKey[];
  persona: SimulationScenario["persona"];
  portraitVon: string;
  factVisuals: FactVisual[];
  dna: Omit<PersonaDna, "name" | "role" | "objectionPlaybook" | "facts" | "openingLine">;
}

/**
 * Eine Übung aus dem Zwölfer-Set: höchstens 15 Minuten. Fallakte, Kurzkarte, Rolle, Härtegrade und Bewertung kommen
 * unverändert aus der Arbeitsfassung. Die Belege gehen als Zeilen an den Richter, zusammen mit dem Spielraum der
 * lernenden Person; im Briefing stehen dafür die Grafiken (alle Angaben der Belege stehen auch in der Fallakte).
 */
function ausSet(t: LangText, z: SetZusatz): SimulationScenario {
  return {
    id: z.id,
    title: z.title,
    teaser: z.teaser,
    conversationType: z.conversationType,
    difficulty: z.difficulty,
    category: z.category,
    competencyFocus: z.competencyFocus,
    durationMin: 15,
    locale: "de",
    nurBetreiber: true,
    portraitVon: z.portraitVon,
    maxUserTurns: 50,
    persona: z.persona,
    candidateBriefing: {
      yourRole: t.karte.yourRole,
      relationship: t.karte.relationship,
      incidents: t.karte.incidents,
      factSheet: [t.spielraum, ...t.belege],
      factVisuals: z.factVisuals,
      goals: t.karte.goals,
      methode: t.karte.methode,
      expectation: t.karte.expectation,
      timeboxMin: 15,
      langtext: t.langtext,
    },
    personaDna: { ...z.dna, name: z.persona.name, role: z.persona.role, objectionPlaybook: [], facts: [], openingLine: t.eroeffnung },
    rolleLang: { ansprache: t.ansprache, rolle: t.rolle, verhalten: t.verhalten, haerte: { mild: t.sanft, hart: t.hart } },
    assessment: {
      competencies: anker("de", t.faehigkeiten),
      passThreshold: 0.6,
      checkPassThreshold: 0.75,
      checkpoints: t.pruefpunkte,
    },
  };
}

const stone = ausSet(LANG_TEXTE.stone, {
  id: "sim-lang-stone",
  title: "Starke Zahlen, verärgerte Leute — Mitarbeitergespräch mit Erik Stone",
  teaser:
    "Dein stärkster Regionalleiter liefert Zahlen und verliert Leute. Du sollst sein Verhalten ansprechen, ohne ihm den Antrieb zu nehmen, und ihn zugleich für eine zweite Region gewinnen. Ausführliche Übung mit ganzer Fallakte.",
  conversationType: "mitarbeitergespräch",
  difficulty: 3,
  category: "mitarbeiterfuehrung",
  competencyFocus: ["C3", "C5"],
  persona: { name: "Erik Stone", role: "Regionalleiter Vertrieb Ost", voice: "florian-hd", firma: "Kronau Dichtungstechnik" },
  portraitVon: "sim-appraisal-stone",
  factVisuals: [
    {
      kind: "kpis",
      title: "Region Ost unter Erik Stone",
      items: [
        { label: "Im Unternehmen", value: "8 Jahre", sub: "Regionalleiter seit 2 Jahren" },
        { label: "Mitarbeiter", value: "12", sub: "davon 6 im Außendienst" },
        { label: "Kündigungen im letzten halben Jahr", value: "3", sub: "Stellen noch offen, die Übrigen tragen mehr Last" },
      ],
      note: "Umsatz vor seiner Übernahme Jahr für Jahr rückläufig, in seinen ersten Monaten gestoppt. Kundendatenbank in diesem Monat zum ersten Mal schon zum Monatsanfang aktuell. Umsatzbericht je Außendienstler nach A-, B- und C-Kunden; die beiden anderen Regionalleiter legen so geordnete Zahlen bisher nicht vor und begleiten ihre Außendienstler nur sehr zögerlich.",
    },
    {
      kind: "kpis",
      title: "Region Süd",
      items: [
        { label: "Umsatz", value: "rund 15 %", sub: "unter Plan, anders als zugesichert" },
        { label: "Leiter", value: "Herr Imhoff", sub: "krank, lange Reha absehbar" },
      ],
    },
  ],
  dna: {
    background:
      "37, Mechatroniker und Maschinenbauingenieur, seit acht Jahren bei Kronau Dichtungstechnik: erst Außendienst im Raum Dresden, seit zwei Jahren Regionalleiter Vertrieb Ost mit zwölf Mitarbeitern.",
    selfImage:
      "Sieht sich als den, der die Region gedreht hat und an Zielen und Ergebnissen gemessen werden will. Sein Eingreifen bei Kunden hält er für Vorbild.",
    publicBehavior: [
      "Gut gelaunt und selbstsicher, rechnet mit Lob.",
      "Erzählt bei Kritik zuerst, was er erreicht hat.",
      "Wird kurz angebunden, wenn er sich belehrt oder kleingemacht fühlt.",
    ],
    hiddenDrivers: [
      "Ihn kränkt, wenn seine Aufbauarbeit als selbstverständlich gilt und er als das Problem dasteht.",
      "Er weiß nicht, wie man Kollegen gewinnt, denen man nichts anweisen kann.",
      "Ihm ist nicht entgangen, dass Herr Fehr seit dem Kundenabend still ist.",
    ],
    positions: [
      "Sein Eingreifen in Kundentermine ist richtig, das Ergebnis gibt ihm recht.",
      "Die drei, die gekündigt haben, waren schwache Leute.",
      "Zwei Regionen kann auf Dauer niemand gut führen; wenn doch, dann mit rund 20 Prozent mehr Gehalt.",
    ],
    interests: [
      "Dass seine Arbeit gesehen wird und Schule macht.",
      "Dass Mehrarbeit ein Ende hat, anerkannt wird und die Region Ost nicht leidet.",
    ],
    concessionConditions: [
      "Das Gegenüber würdigt seine Aufbauarbeit an einem Beispiel und fragt nach seiner Sicht.",
      "Ihm wird an einem Vorfall gezeigt, was geschah und wie es auf den anderen wirkte.",
      "Für die Region Süd sind Dauer, Entlastung und Anerkennung geklärt.",
    ],
    escalationTriggers: [
      "Pauschale Kritik oder Belehrung.",
      "Der Eindruck, er sei das Problem, während Kollegen mit schwächeren Zahlen unbehelligt bleiben.",
    ],
    personality: { tone: "Selbstbewusst, zupackend, siezt.", quirks: ["Verweist auf seine Zahlen, wenn er sich angegriffen fühlt."] },
    knowledgeBounds: [
      "Weiß nicht, dass Herr Fehr bei der Geschäftsführung war und wie gekränkt er ist.",
      "Weiß nicht, wie lange Herr Imhoff ausfällt, wie weit die Region Süd unter Plan liegt und dass er sie übernehmen soll.",
    ],
  },
});

const weber = ausSet(LANG_TEXTE.weber, {
  id: "sim-lang-weber",
  title: "Erst verstehen — Bedarfsgespräch mit Tomas Weber",
  teaser:
    "Ein Kunde, der seit einer missglückten Aktion kleiner bestellt, gibt Dir wenig Zeit und will keine Präsentation. Finde heraus, was ihn die Aktionswochen kosten und wer über eine Änderung entscheidet. Ausführliche Übung mit ganzer Fallakte.",
  conversationType: "bedarfsgespräch",
  difficulty: 2,
  category: "vertrieb",
  competencyFocus: ["C5", "C2", "C1"],
  persona: { name: "Tomas Weber", role: "Leiter Category Management Tiefkühl", voice: "florian-hd", firma: "Handelsgruppe Velten" },
  portraitVon: "sim-discovery-weber",
  factVisuals: [
    {
      kind: "trend",
      title: "Umsatz von NorthBay mit Velten in Millionen Euro pro Jahr",
      points: [
        { label: "Vorjahr", value: 6.9 },
        { label: "Aktuell", value: 6.4, approx: true },
      ],
      note: "Laufendes Jahr als Hochrechnung. BlueCrest-Aktionen pro Jahr: bisher 6, im laufenden Jahr 4.",
    },
    {
      kind: "kpis",
      title: "Aktion im Frühjahr, BlueCrest Seelachsfilet",
      items: [
        { label: "Empfehlung von NorthBay", value: "12.000 Kartons", sub: "bestellt 12.000; im Jahr davor 10.000" },
        { label: "In der Aktionswoche verkauft", value: "10.100 Kartons", sub: "Restware 1.900" },
        { label: "Abschrift bei Velten", value: "19.000 Euro", sub: "Herr Weber verlangte die Hälfte" },
      ],
      note: "Das Antwortschreiben von NorthBay zwei Wochen später lehnte eine Beteiligung ab und verwies darauf, dass der Kunde über die Bestellmenge entscheidet. Zur eigenen Empfehlung und zum Telefonat stand nichts darin, auch kein Wort des Bedauerns.",
    },
    {
      kind: "kpis",
      title: "Herbstaktion, BlueCrest Backfisch",
      items: [
        { label: "Bestellung von Velten", value: "6.800 Kartons", sub: "im Vorjahr 8.000; geliefert wie bestellt" },
        { label: "Stichprobe am Samstag", value: "7 von 24", sub: "besuchten Märkten: Aktionsartikel ausverkauft" },
      ],
    },
    {
      kind: "kpis",
      title: "Lagerreserve im Prognose-Service",
      items: [
        { label: "Fest bestellt", value: "85 %", sub: "der berechneten Aktionsmenge" },
        { label: "Reserve bei NorthBay", value: "15 %", sub: "im Lager Kingsport, auf eigenes Risiko" },
        { label: "Lieferung aus der Reserve", value: "48 Stunden", sub: "fest zugesagt; ohne Reserve fünf Werktage" },
      ],
      note: "Was nicht abgerufen wird, wird nicht berechnet. Der Prognose-Service kostet den Kunden nichts und braucht kein neues System.",
    },
    {
      kind: "kpis",
      title: "Referenz: Handelskette mit 210 Märkten, drei Aktionen",
      items: [
        { label: "Fehlquote der Aktionsartikel", value: "9 % → 3 %", sub: "mit Prognose-Service und Reserve" },
        { label: "Restware beim Kunden", value: "7 % → 2 %", sub: "der Aktionsmenge" },
      ],
      note: "Fehlquote heißt Anteil der Märkte und Tage, an denen der Artikel im Regal fehlte.",
    },
  ],
  dna: {
    background:
      "44, Betriebswirt, sechs Jahre Controlling bei einem Hersteller, seit neun Jahren bei der Handelsgruppe Velten, seit fünf Jahren Leiter Category Management Tiefkühl für rund 320 Märkte.",
    selfImage: "Der, der seine Zahlen kennt und jede Rechnung nachrechnet. Lieferanten misst er an Belegen.",
    publicBehavior: [
      "Höflich, nüchtern und knapp.",
      "Bleibt auf allgemeine Fragen an der Oberfläche.",
      "Nennt Zahlen nur auf Fragen, die an seine letzte Antwort anknüpfen.",
    ],
    hiddenDrivers: [
      "Seine eigene Kennzahl, die Fehlquote, spricht seit zwei Jahren gegen ihn.",
      "Er hat im Frühjahr gegen seine eigene Planung bestellt, auf ein Wort am Telefon hin.",
      "Er muss in sechs Wochen empfehlen, welche drei von fünf Lieferanten im Tiefkühlfisch bleiben.",
    ],
    positions: [
      "NorthBay hat im Frühjahr erst die Menge hochgeredet und dann die Verantwortung bei ihm abgeladen.",
      "Heute keine Präsentation und keine Verhandlung über Preise.",
      "Daten sagt er ohne die Leiterin Logistik nicht zu.",
    ],
    interests: [
      "Volle Truhen in den Aktionswochen ohne neue Restware, belegt und nicht versprochen.",
      "Etwas, das er dem Leiter Einkauf vorlegen kann.",
      "Dass bei NorthBay jemand zum eigenen Anteil am Frühjahr steht.",
    ],
    concessionConditions: [
      "Das Gegenüber stimmt den Ablauf ab und spricht das Frühjahr selbst an, ohne sich zu rechtfertigen.",
      "Seine Lage wird treffend zusammengefasst, bevor ein Angebot kommt.",
      "Der Folgetermin hat einen Zweck, der vor der Leiterin Logistik besteht.",
    ],
    escalationTriggers: ["Ein Angebot, bevor seine Lage verstanden ist.", "Drängen auf einen Termin."],
    personality: { tone: "Analytisch, höflich, schwer zu beeindrucken, siezt.", quirks: ["Fragt bei jeder Zahl, wie sie gemessen wurde."] },
    knowledgeBounds: [
      "Kennt Prognose-Service und Lagerreserve nur vom Hörensagen.",
      "Weiß nicht, was der frühere Betreuer notiert hat und ob bei NorthBay je über eine Beteiligung entschieden wurde.",
    ],
  },
});

/** Rollenspiele mit langer Rolle; nur für Betreiber-Konten (Schalter COACH_LANGROLLE). */
/**
 * 09.12.2026 (Owner: alle zwölf einstellen): die zehn weiteren Übungen des Zwölfer-Sets. Stammdaten stehen hier,
 * Kartentext, Kacheln und Charakterbogen je Übung in lang-zusatz/<schlüssel>.ts. Stimme und Bild kommen vom
 * bisherigen Rollenspiel mit derselben Figur; Tobias Engel ist neu und leiht sich ein Bild.
 */
type SetStamm = Omit<SetZusatz, "teaser" | "factVisuals" | "dna">;
const mitZusatz = (t: LangText, s: SetStamm, z: LangZusatz): SimulationScenario => ausSet(t, { ...s, ...z });

const nolanSet = mitZusatz(
  LANG_TEXTE.nolan,
  {
    id: "sim-lang-nolan",
    title: "Zusagen und Zahlen — Mitarbeitergespräch mit Dr. Nolan",
    conversationType: "mitarbeitergespräch",
    difficulty: 3,
    category: "mitarbeiterfuehrung",
    competencyFocus: ["C5", "C2"],
    persona: { name: "Dr. A. Nolan", role: "Gesamtleiter IT", voice: "florian-hd", firma: "Redwater Foods" },
    portraitVon: "sim-critique-vance",
  },
  zNolan
);

const falk = mitZusatz(
  LANG_TEXTE.falk,
  {
    id: "sim-lang-falk",
    title: "Neue Linie, bewährtes Geschäft — Gespräch in der Doppelspitze mit Ruben Falk",
    conversationType: "kollegengespräch",
    difficulty: 3,
    category: "zusammenarbeit",
    competencyFocus: ["C1", "C5", "C2"],
    persona: { name: "Ruben Falk", role: "Leiter Produktlinie Stammsortiment", voice: "florian-hd", firma: "Ardenta Schmierstoffe AG" },
    portraitVon: "sim-peer-falk",
  },
  zFalk
);

const roth = mitZusatz(
  LANG_TEXTE.roth,
  {
    id: "sim-lang-roth",
    title: "Fair bleiben unter Azubis — Kollegengespräch mit Deniz Roth",
    conversationType: "kollegengespräch",
    difficulty: 2,
    category: "zusammenarbeit",
    competencyFocus: ["C5", "C2", "C6"],
    persona: { name: "Deniz Roth", role: "Auszubildender im dritten Jahr, Einkauf", voice: "florian-hd", firma: "Tannwald Outdoor GmbH" },
    portraitVon: "sim-azubi-roth",
  },
  zRoth
);

const engel = mitZusatz(
  LANG_TEXTE.engel,
  {
    id: "sim-lang-engel",
    title: "Zurück aus der Weiterbildung — Mitarbeitergespräch mit Tobias Engel",
    conversationType: "mitarbeitergespräch",
    difficulty: 2,
    category: "mitarbeiterfuehrung",
    competencyFocus: ["C5", "C3", "C4"],
    persona: { name: "Tobias Engel", role: "Mitarbeiter im Controlling", voice: "florian-hd", firma: "Sedura GmbH" },
    portraitVon: "sim-performance-reed",
  },
  zEngel
);

const morgan = mitZusatz(
  LANG_TEXTE.morgan,
  {
    id: "sim-lang-morgan",
    title: "Harmonie und Steuerung — Coaching-Gespräch mit Hanna Morgan",
    conversationType: "mitarbeitergespräch",
    difficulty: 2,
    category: "mitarbeiterfuehrung",
    competencyFocus: ["C3", "C5", "C6"],
    persona: { name: "Hanna Morgan", role: "Kundenverantwortliche Sparte Logistik", voice: "seraphina-hd", firma: "Corvin Gruppe" },
    portraitVon: "sim-coaching-morgan",
  },
  zMorgan
);

const lang = mitZusatz(
  LANG_TEXTE.lang,
  {
    id: "sim-lang-lang",
    title: "Der frühere Chef im Nachbarwerk — Kollegengespräch mit Viktor Lang",
    conversationType: "kollegengespräch",
    difficulty: 3,
    category: "zusammenarbeit",
    competencyFocus: ["C1", "C5", "C8"],
    persona: { name: "Viktor Lang", role: "Werksleiter Brevik 2", voice: "florian-hd", firma: "Halvik Seafood AG" },
    portraitVon: "sim-peer-lang",
  },
  zLang
);

const marten = mitZusatz(
  LANG_TEXTE.marten,
  {
    id: "sim-lang-marten",
    title: "Zu teuer — Preisgespräch mit Yvonne Marten",
    conversationType: "preisverhandlung",
    difficulty: 2,
    category: "vertrieb",
    competencyFocus: ["C2", "C1", "C5"],
    persona: { name: "Yvonne Marten", role: "Leiterin Einkauf", voice: "seraphina-hd", firma: "Mensano" },
    portraitVon: "sim-price-marten",
  },
  zMarten
);

const hartmann = mitZusatz(
  LANG_TEXTE.hartmann,
  {
    id: "sim-lang-hartmann",
    title: "Die verpasste Lieferung — Beschwerdegespräch mit Lena Hartmann",
    conversationType: "kundengespräch",
    difficulty: 2,
    category: "stakeholder",
    competencyFocus: ["C5", "C6", "C1"],
    persona: { name: "Lena Hartmann", role: "Marktleiterin Nordkauf Northport-Hafen", voice: "seraphina-hd", firma: "Nordkauf" },
    portraitVon: "sim-complaint-hartmann",
  },
  zHartmann
);

const jansen = mitZusatz(
  LANG_TEXTE.jansen,
  {
    id: "sim-lang-jansen",
    title: "Die leise Kritik — Gespräch mit Merle Jansen",
    conversationType: "mitarbeitergespräch",
    difficulty: 2,
    category: "mitarbeiterfuehrung",
    competencyFocus: ["C8", "C5", "C4"],
    persona: { name: "Merle Jansen", role: "Produktentwicklerin", voice: "seraphina-hd", firma: "Kontura Software GmbH" },
    portraitVon: "sim-feedback-jansen",
  },
  zJansen
);

const rieger = mitZusatz(
  LANG_TEXTE.rieger,
  {
    id: "sim-lang-rieger",
    title: "Über meinen Kopf hinweg — Feedbackgespräch mit Stefan Rieger",
    conversationType: "feedbackgespräch",
    difficulty: 2,
    category: "zusammenarbeit",
    competencyFocus: ["C5", "C1", "C2"],
    persona: { name: "Stefan Rieger", role: "Leiter Vertriebsinnendienst", voice: "florian-hd", firma: "Hollberg Antriebstechnik" },
    portraitVon: "sim-upward-rieger",
  },
  zRieger
);

/** Die zwölf Übungen des Sets in der Reihenfolge 01 bis 12: Das ist der Katalog der Betreiber-Konten. */
export const LANGROLLEN_KATALOG: SimulationScenario[] = [
  nolanSet,
  falk,
  roth,
  engel,
  stone,
  morgan,
  lang,
  weber,
  marten,
  hartmann,
  jansen,
  rieger,
];

/**
 * Alles, was über die Kennung auffindbar bleibt: die zwölf und davor die erste, 30 Minuten lange Fassung von
 * Dr. Nolan (`sim-ac-nolan`, 06.12.2026). Sie steht nicht mehr im Katalog, damit es nur einen Dr. Nolan gibt,
 * bleibt aber für die Läufe und Auswertungen da, die mit ihr geführt wurden.
 */
export const LANGROLLEN_SCENARIOS: SimulationScenario[] = [nolan, ...LANGROLLEN_KATALOG];

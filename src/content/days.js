// Inhoud van de luikjes. Elk luikje heeft een type:
//
//   text  – een boodschap:      { type: 'text', title, text }
//           (note: true → eerste alinea als inleiding, de rest gecentreerd op een opgeplakt briefje)
//           (enters en witregels in de tekst blijven behouden; gebruik `backticks` voor tekst over meerdere regels)
//   photo – foto met tekst:     { type: 'photo', title, image, alt, caption }
//           (zet de foto in src/images/, importeer hem bovenaan dit bestand en gebruik bv. image: clownie;
//            zonder image wordt een placeholder getoond)
//   quiz  – mini-spelletje:     { type: 'quiz', title, question, options: [...], answer, explanation }
//           (answer = index van het juiste antwoord, beginnend bij 0)
//           optioneel wrong: { image, alt, caption } – foto die even verschijnt bij een fout antwoord
//   puzzle – schuifpuzzel:      { type: 'puzzle', title, image, alt, caption }
//           (caption verschijnt als de puzzel af is; optioneel size: 4 voor 4×4 i.p.v. 3×3;
//            gebruik een liggende foto, best verkleind tot ±1500 px breed)
//   snow  – foto onder sneeuw:  { type: 'snow', title, image, alt, caption }
//           (veeg de sneeuw weg; caption verschijnt als (bijna) alles weg is)
//   setShoe: true – (bij elk type) extra knop "Zet je schoen voor Sinterklaas" op het kaartje;
//           daarna staat de lege laars met een wortel onder de boom, vanaf 6 december vol snoepgoed
//   video – filmpje met tekst: { type: 'video', title, video, alt, caption }
//           (speelt als een gif: vanzelf, zonder geluid, telkens opnieuw; zet het filmpje in src/videos/,
//            best eerst verkleind tot een mp4 van ±1 MB)
//   guess – raad het getal:    { type: 'guess', title, question, since: 'JJJJ-MM-DD', caption, wrong }
//           (het juiste getal = aantal dagen sinds `since`, berekend op de dag zelf; in caption: {n}, {weeks}, {hours})
//   memory – memoryspel:       { type: 'memory', title, intro, caption, images: [{ image, alt }, …] }
//           (elke foto komt twee keer voor; vierkante foto's van ±480 px werken het best)
//   capsule – tijdcapsule:     { type: 'capsule', title, intro, sealedText }
//           (zij schrijft een berichtje; het wordt versleuteld op Netlify bewaard en is pas vanaf 24 december
//            leesbaar via de geheime pagina /capsule. Zie netlify/functions/capsule.mjs)
//   letter – brief in de tijdcapsule: { type: 'letter', title, intro, text, signature }
//           (eerst een dichte tijdcapsule met intro erboven; tik = dop eraf en de opgerolde brief schuift eruit,
//            tik op de brief = lintje eraf en hij gaat open. Enters in text blijven behouden. Al eens gelezen: meteen de brief)
//   zoom  – waar was dit?:     { type: 'zoom', title, question, image, alt, answers: [...], focus, zooms, explanation, hint }
//           (de foto begint ingezoomd op focus = [% van links, % van boven] en zoomt bij elk fout antwoord verder uit;
//            zooms = de vergrotingen, standaard [5, 3.6, 2.6, 1.9, 1.4] → na 5 foute pogingen de volle foto + hint;
//            antwoorden zoals bij answer. Gebruik een liggende foto, ±2400 px breed zodat hij scherp blijft)
//   answer – typvraag:         { type: 'answer', title, question, answers: [...], explanation, hint }
//           (ze typt het antwoord; hoofdletters, leestekens en een kleine typfout tellen niet mee;
//            answers = alle antwoorden die goed zijn; hint verschijnt na 3 foute pogingen, zonder hint geen tip)
//   lock  – cijferslot:         { type: 'lock', title, code, hint, image, alt, caption }
//           (het slot hangt voor de geblurde foto; draai de wieltjes en druk op de knop. Fout: het slot schudt.
//            Juist: het slot springt open en valt weg, de foto wordt scherp en caption verschijnt;
//            zonder hint geen hint-tekstje)
//   claw  – grijpmachine:      { type: 'claw', title, intro, image, alt, caption }
//           (poging 1 en 2 mislukken altijd; vanaf poging 3 wint ze als ze op het groene dinootje mikt.
//            Daarna verschijnt de foto met caption. De 3D-machine zelf staat in src/claw/)
//   snowglobe – sneeuwbol:   { type: 'snowglobe', title, intro, image, alt, photo, photoAlt, caption }
//           (image = vierkante uitsnede in de bol, eerst helemaal ondergesneeuwd; vegen, tikken of de gsm schudden
//            jaagt de sneeuw op. Is hij weg, dan verschijnt na een paar tellen vanzelf de volle foto `photo` met caption)
//   axe   – bijlwerpen:         { type: 'axe', title, intro, images: [{ image, alt }, …], caption }
//           (5 bijlen: 3 op de roos (5/3/2/1 punten), 2 op zwevende hartjes (3, het gouden 5). Tik of druk op
//            Gooi! als het vizier goed staat. Daarna de score, en de foto's (als polaroids) met caption)
//   lovetest – liefdestest:   { type: 'lovetest', title, intro, measurements: [...], early: [...], questions, result, caption }
//           (ze houdt haar vinger op de scanner; measurements verschijnen een voor een, en wat na
//            '… ' staat komt even later. early = gemopper als ze te vroeg
//            loslaat. questions: [{ question, options: [{ label, reply }, …] }], elk antwoord is goed;
//            disabled: true = grijs en niet aan te klikken. result = de score)
//   hangman – galgje:         { type: 'hangman', title, intro, rounds: [{ word, hint }, …], caption }
//           (een sneeuwman smelt bij elke foute letter; na 7 fouten mag ze hetzelfde woord opnieuw proberen.
//            hint is optioneel; accenten en spaties mogen (E vult ook Ë in). caption verschijnt na het laatste woord)
//   date  – datum raden:        { type: 'date', image, alt, caption, date: 'JJJJ-MM-DD', explanation, wrongs: [...] }
//           (foto met vraag; een knop opent een kalender. Fout: één willekeurige reactie uit wrongs (foto
//            { image, alt, caption } of tekst { emoji, caption }), daarna een hint of het vroeger of later was)
//   cipher – geheime boodschap: { type: 'cipher', title, intro, message, shift, explanation }
//           (message staat versleuteld: elke letter `shift` plaatsen verder in het alfabet, standaard 7.
//            Ze draait aan een codewiel tot de boodschap leesbaar wordt; explanation verschijnt dan, standaard "Ontcijferd!")
//   map   – kaartquiz:          { type: 'map', title, question, places: [{ name, lat, lon, label }], answer, explanation, wrong }
//           (kaartje rond Brugge–Gent met een wit bolletje per plek; ze kiest er een en drukt op Indienen.
//            answer = index van de juiste plek; label = 'right' (standaard), 'left', 'top' of 'bottom' voor de naam;
//            wrong = foto bij een fout antwoord, zoals bij quiz. De kaart zelf: src/content/flanders-map.js)
//   maze  – doolhof:           { type: 'maze', title, intro, caption, image, alt, size, seed, length, branching }
//           (sleep de ster met je vinger naar het cadeautje; achter de ster gaan kerstlichtjes branden en onderweg
//            liggen 3 hartjes. Bij het cadeautje verschijnt caption als briefje, optioneel met een foto (image, alt).
//            size = vakjes per zijde (standaard 7), seed = welk doolhof (ander getal = ander doolhof),
//            length = [min, max] vakjes van het juiste pad (standaard [19, 25], ±20 seconden),
//            branching = hoeveel splitsingen onderweg (standaard 0.25; 0 = lange gangen zonder keuzes))
//   shoe  – Sinterklaas-schoentje: { type: 'shoe', title, intro, image, alt, note, signature, letter }
//           (geen hamer: de bal gaat meteen open en blijft heel; het schoentje onder de boom opent hem ook.
//            Tik op het schoentje: het snoepgoed springt eruit, daarna verschijnen de foto en een briefje (note);
//            letter = de chocoladeletter, zonder letter wordt het een chocoladehartje;
//            image: null toont een placeholder, zonder image en alt geen foto)
//
// Dagen die hier nog niet staan, tonen "Wat hier in zit, volgt binnenkort…".

import clownie from '../images/clownie.jpg'
import eerste from '../images/eerste.jpg'
import auwch from '../images/auwch.jpg'
import schuif from '../images/schuif-web.jpg'
import ski from '../images/ski-web.jpg'
import strand from '../images/strand-web.jpg'
import varenna from '../images/varenna-web.jpg'
import sint from '../images/sint.jpg'
import kerst from '../images/kerst-web.jpg'
import yoshi from '../images/yoshi-web.jpg'
import mountainGlobe from '../images/mountainn-globe.jpg'
import mountain from '../images/mountainn-web.jpg'
import bijl1 from '../images/bijl1-web.jpg'
import bijl2 from '../images/bijl2-web.jpg'
import memZee from '../images/memory-zee.jpg'
import memBenen from '../images/memory-benen.jpg'
import memDolomieten from '../images/memory-dolomieten.jpg'
import memMeer from '../images/memory-meer.jpg'
import memWandel from '../images/memory-wandel.jpg'
import foodFirst from '../images/food-first-web.jpg'
import bebe from '../videos/bebe-web.mp4'

// Foto die even verschijnt bij een fout antwoord (bal 3 en 13)
const slaperig = {
  image: auwch,
  alt: 'Een meisje met een bril kijkt slaperig naar een croissant aan de ontbijttafel',
  caption: 'Nog niet goed wakker zeker?',
}

export const DAYS = {
  1: {
    type: 'photo',
    title: 'Welkom in december!',
    image: clownie,
    alt: 'Een kleine clown met een rode neus, een papieren hoedje en een hartje op de wang',
    caption: 'Kom elke dag tot kerst terug voor een klein berichtje 🤗',
  },
  2: {
    type: 'photo',
    image: eerste,
    alt: 'Een meisje in een roze T-shirt ligt te slapen op bed met een knuffel in haar armen',
    caption: 'Dit is mijn eerste foto van jou haha, Twix was er toen nog niet :)',
  },
  3: {
    type: 'quiz',
    title: 'Raad eens!',
    question: 'Op welke dag zagen we elkaar voor de allereerste keer?',
    options: ['30 september 2023', '7 oktober 2023', '14 oktober 2023', '4 november 2023'],
    answer: 1,
    explanation: 'Juist! Op 7 oktober 2023 zagen we elkaar voor de allereerste keer.',
    wrong: slaperig,
  },
  4: {
    type: 'puzzle',
    title: 'Schuifpuzzel!',
    image: schuif,
    alt: 'Selfie van ons twee aan het water bij zonsondergang',
    caption: 'Gelukt! 🧩',
  },
  5: {
    type: 'snow',
    title: 'Brrr, sneeuw!',
    image: ski,
    alt: 'Zwart-witfoto van ons twee met skihelm en skibril, hoofden tegen elkaar in de sneeuw',
    caption: 'Ik kijk er enorm naar uit om samen met jou op skivakantie te gaan!',
    setShoe: true,
  },
  6: {
    type: 'shoe',
    title: 'Sinterklaas is geweest!',
    intro: 'Kijk eens, je schoentje staat vol… Tik erop!',
    image: sint,
    alt: 'Kinderfoto van een lachend jongetje in een geruit hemdje',
    note: 'Omdat je dit jaar zo braaf was… meestal dan toch 😇\nGisteren bijvoorbeeld 🤦',
    signature: 'De Sint',
  },
  7: {
    type: 'lock',
    title: 'Kraak het slot!',
    code: '1608',
    hint: '',
    image: strand,
    alt: 'Vuurwerk boven het strand in de nacht, met silhouetten van toeschouwers op de voorgrond',
    caption: '',
  },
  8: {
    type: 'answer',
    title: 'Muziekquiz 🎶',
    question: 'Wat is mijn lievelingsliedje?',
    answers: ['Hey There Delilah', 'Delilah'],
    explanation: 'Juist! Hey There Delilah 🎶',
    hint: 'het begint met "Hey there…"',
  },
  9: {
    type: 'video',
    video: bebe,
    alt: 'Filmpje van iemand die door een dennenbos met mos wandelt',
    caption: 'Ik deze vrijdag onderweg naar bebe 🥰',
  },
  10: {
    type: 'capsule',
    title: 'Tijdcapsule ⏳',
    intro: 'Schrijf een berichtje voor mij. Ik mag het pas op 24 december lezen 🔒 En die dag zit er in bal 24 ook iets van mij voor jou 🎁',
  },
  11: {
    type: 'zoom',
    title: 'Waar was dit? 🔍',
    question: 'Ik zoom in op een foto van ons. Weet jij waar hij genomen is?',
    image: varenna,
    alt: 'Wij samen voor een boot met "Varenna" erop, met de kleurrijke huisjes van Varenna erachter',
    answers: ['Varenna'],
    focus: [12, 16],
    hint: 'Nu zie je alles… kijk eens goed naar de boot 😉',
    explanation: 'Juist! Varenna 🇮🇹',
  },
  12: {
    type: 'memory',
    title: 'Memory 🧠',
    intro: 'Zoek de paren! Draai telkens twee kaartjes om.',
    caption: 'Alle paren gevonden! Op naar nog veel meer avonturen samen 🏔️❤️',
    images: [
      { image: memZee, alt: 'Wij samen aan zee, met een zonnebril in jouw haar' },
      { image: memBenen, alt: 'Onze benen op een houten bank met de bergen op de achtergrond' },
      { image: memDolomieten, alt: 'Wij samen voor grote grijze bergtoppen in de Dolomieten' },
      { image: memMeer, alt: 'Wij samen aan een groenblauw bergmeer met bootjes' },
      { image: memWandel, alt: 'Wij die over een smal bergpad wandelen tussen de puntige bergtoppen' },
    ],
  },
  13: {
    type: 'guess',
    title: 'Raad het getal 🔢',
    question: 'Hoeveel dagen zijn wij vandaag samen?',
    since: '2024-08-16',
    caption: 'Juist! Vandaag al {n} dagen samen ❤️ Dat is {weeks} weken, of {hours} uur.',
    wrong: slaperig,
  },
  14: {
    type: 'maze',
    title: 'Doolhof ✨',
    intro: 'Help het sterretje door het sneeuwdoolhof naar je cadeautje!',
    caption:
      'was moeilijker dan ik dacht om te programmeren... Had het ook een beetje beter verwacht oeps. Teveel energie zit hierin om het niet te gebruiken. Ly x',
    size: 10,
    length: [40, 55],
    branching: 0.25,
  },
  15: {
    type: 'map',
    title: 'Raad eens! 💋',
    question: 'Waar was onze eerste kus? Kies de plek op de kaart.',
    places: [
      { name: 'Aalter', lat: 51.089, lon: 3.448 },
      { name: 'Gent', lat: 51.054, lon: 3.717, label: 'bottom' },
      { name: 'Brugge', lat: 51.209, lon: 3.225 },
      { name: 'Lochristi', lat: 51.096, lon: 3.833, label: 'top' },
    ],
    answer: 0,
    explanation:
      'Juist! Onze eerste kus was in Aalter 💋\nOp een vrijdagavond rond half 11 na het kijken van de opening van High School Musical haha',
    wrong: slaperig,
  },
  16: {
    type: 'text',
    note: true,
    text: `Vandaag zit er niets in de bal…

Ik hang aan de muur..
maar ben geen schilderij.
Ik draag van alles en klaag nooit.
Op mij woont iets groens dat nooit iets zegt.`,
  },
  17: {
    type: 'cipher',
    title: 'Geheime boodschap 🔐',
    intro: 'Er is een geheime boodschap voor jou onderschept… Draai aan het codewiel om hem te ontcijferen!',
    message: 'bal 16 is een zoektocht',
    shift: 7,
  },
  18: {
    type: 'date',
    image: foodFirst,
    alt: 'Twee borden met een burger, frietjes en appelmoes op een zwarte tafel met kaarslicht en wijnglazen',
    caption: "mijn ALLEREERSTE foto van ons 'samen', weet je nog wanneer dit was?",
    date: '2024-08-05',
    explanation: 'Juist! Op 5 augustus 2024 📸🍔',
    wrongs: [
      { ...slaperig, caption: 'Je bent nog niet goed wakker blijkbaar' },
      { emoji: '💔', caption: 'Het pakt mij dat je het niet weet' },
      { emoji: '🐶', caption: 'Zelfs Twix wist dit…' },
    ],
  },
  19: {
    type: 'hangman',
    title: 'Red de sneeuwman! ⛄',
    intro: 'Raad het woord, letter per letter. Bij elke fout smelt hij een beetje…',
    rounds: [
      { word: 'Dolomieten' },
      { word: 'Hurghada' },
      { word: 'Samoëns' },
    ],
    caption: 'Alle drie geraden, de sneeuwman is gered! ⛄',
  },
  20: {
    type: 'lovetest',
    title: 'De liefdestest 💘',
    intro: 'Een uiterst wetenschappelijk toestel. Leg je vinger op de scanner en laat niet los.',
    measurements: [
      'Ochtendhumeur gedetecteerd… 94%',
      'Koppigheid… buiten meetbereik',
      'Deel van het bed in gebruik… 83%',
      'Kans op gelijk hebben… minimaal',
      'Luistervermogen… sorry, wat?',
    ],
    early: ['Hé, niet loslaten!', 'Geduld… ook niet aanwezig.', 'Dit komt in het verslag.'],
    questions: [
      {
        question: 'Wie heeft er altijd gelijk?',
        options: [
          { label: 'Ik', reply: 'Genoteerd. Niet geverifieerd.' },
          { label: 'Ook ik', reply: 'Een verrassend antwoord. Niet dus.' },
        ],
      },
      {
        question: 'Hoe grappig is jouw liefje?',
        options: [
          { label: 'Heel grappig', reply: 'Dat is juist. Geen verdere vragen.' },
          { label: 'Mwa', reply: 'Antwoord geweigerd. Opgeslagen als "heel grappig".' },
        ],
      },
      {
        question: 'Jij hebt nog frietjes, jouw liefje niet meer. Deel je?',
        options: [
          { label: 'Natuurlijk', reply: 'Wat ben je toch een engeltje' },
          { label: 'Nee', disabled: true },
        ],
      },
    ],
    result: '1007%',
    caption: 'Toestel defect. Zo’n hoge score was niet voorzien 💥',
  },
  21: {
    type: 'claw',
    title: 'Grijpmachine 🕹️',
    intro: 'Pak het groene dinootje. Makkelijk, toch? De machine werkt op kusjes.',
    image: yoshi,
    alt: 'Jouw liefje in een witte coltrui met een groene Yoshi-knuffel, voor een rij grijpmachines',
    caption: 'De eerste en waarschijnlijk ook laatste keer dat dit lukte haha. Kunnen we ook even stilstaan bij hoe cool dit gemaakt is? Hier zit veel tijd in haha.. oeps',
  },
  22: {
    type: 'snowglobe',
    title: 'Sneeuwbol ❄️',
    intro: 'Er zit iets moois in deze sneeuwbol, maar het is helemaal ondergesneeuwd. Schud maar eens!',
    image: mountainGlobe,
    alt: 'Wij twee dicht tegen elkaar op een groene berghelling met dennenbomen',
    photo: mountain,
    photoAlt: 'Wij twee op een groene berghelling, met daarachter de grote grijze bergtoppen van de Dolomieten',
    caption: 'Mijn outfit was hier zo matchende met de omgeving omg slayy 💅',
  },
  23: {
    type: 'axe',
    title: 'Bijlwerpen 🪓',
    intro: 'Weet je nog, de bijlwerpzaal? Tik als het vizier goed staat!',
    images: [
      { image: bijl1, alt: 'Bijlwerpen naar een houten schijf vol geprojecteerde hartjes' },
      { image: bijl2, alt: 'Bijlwerpen naar een houten schijf met groene ringen' },
    ],
    caption: 'Tijd voor een revanche in het echt? 🪓',
  },
  24: {
    type: 'letter',
    title: 'Voor jou 💌',
    intro: 'Weet je nog, de tijdcapsule van 10 december? 💭',
    text: `Dag kleine tijger,
moment van schrijven is 10/12, 11u38.

Ik hoop dat je de afgelopen maand genoten hebt van een dagelijkse verrassing, en ik hoop even zeer dat ik geen bal vergeten maken heb...
Alles is met veel plezier en veel overtuiging in elkaar gestoken geweest zodat jij elke dag mooi kon inzetten. Ik zie je heel heel graag en geniet van elk moment in jouw bijzijn. Er is dan ook uiteraard niks dat ik aan jou zou veranderen! Of toch.. zo goed als niks. Dit is het punt waarop jij dan zegt dat ik pech heb en ik je maar moet nemen zoals je bent haha. En dat doe ik ook, want mijn liefje is de total package.

Alvast een vrolijke Kerst en happy happy New Year.
Morgen nog een "laatste" "wink" bal en dan is missie volbracht!

Je kapoen`,
  },
  25: {
    type: 'photo',
    image: kerst,
    alt: 'Wij samen in de zetel naast een versierde kerstboom met rode strikken en lichtjes',
    caption: 'MERRY CHRISTMASSS!!!!!',
  },
}

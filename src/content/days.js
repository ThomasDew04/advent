// Inhoud van de luikjes. Elk luikje heeft een type:
//
//   text  – een boodschap:      { type: 'text', title, text }
//   photo – foto met tekst:     { type: 'photo', title, image, alt, caption }
//           (zet de foto in src/images/, importeer hem bovenaan dit bestand en gebruik bv. image: clownie;
//            zonder image wordt een placeholder getoond)
//   quiz  – mini-spelletje:     { type: 'quiz', title, question, options: [...], answer, explanation }
//           (answer = index van het juiste antwoord, beginnend bij 0)
//           optioneel wrong: { image, alt, caption } – foto die even verschijnt bij een fout antwoord
//
// Dagen die hier nog niet staan, tonen "Wat hier in zit, volgt binnenkort…".

import clownie from '../images/clownie.jpg'
import eerste from '../images/eerste.jpg'
import auwch from '../images/auwch.jpg'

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
    wrong: {
      image: auwch,
      alt: 'Een meisje met een bril kijkt slaperig naar een croissant aan de ontbijttafel',
      caption: 'Nog niet goed wakker zeker?',
    },
  },
}

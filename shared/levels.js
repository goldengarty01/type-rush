// Practice levels: each one builds a fresh random text, has a speed and
// accuracy goal, and pays its reward the first time it is passed.
import { PARAGRAPHS } from './paragraphs.js'

const pick = (list, rand) => list[Math.floor(rand() * list.length)]
const shuffle = (list, rand) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const words = (pool, n, rand) => {
  const out = []
  while (out.length < n) {
    const w = pick(pool, rand)
    if (w !== out[out.length - 1]) out.push(w)
  }
  return out.join(' ')
}
const sentences = (pool, n, rand) => shuffle(pool, rand).slice(0, n).join(' ')
const num = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1))

const HOME_ROW = 'as ask asks sad dad lad lads all fall falls add adds flask glad gal hall half has had lag flag flags glass dash lash shall salad hash'.split(' ')
const UPPER_HOME = 'the that there they she he her here is it its of for to too two was wish said quiet quite poet hope path type read ready road story house short fast fresh light right sight great water fire sort horse sleep street total ship fit gift sad dog field rough'.split(' ')
const COMMON = 'and the car can move very fast when you type each word with care but a small mistake will slow it down so keep calm look ahead and let your hands find every key on their own now drive home before the light turns green again'.split(' ')
const CAPITALS = [
  'Tom drove to Paris in May.',
  'Lily and Sam won the Grand Prix.',
  'The race in Monaco starts on Sunday.',
  'Mia said Hello to the crew.',
  'We left London at Noon.',
  'Ben has a red car called Rocket.',
  'The Alps look huge from Italy.',
  'Ava fixed the engine on Friday.',
  'Leo waved at the crowd in Tokyo.',
  'Our team flew to Brazil in June.',
  'Zoe keeps her helmet in the van.',
  'Max and Ruby practise every Monday.',
]
const COMMAS = [
  'Keep your hands low, your eyes up, and your mind calm.',
  'After the rain stopped, the track dried quickly.',
  'Apples, pears, plums and grapes filled the basket.',
  'When the lights go out, press the first key.',
  'The car was fast, light and very loud.',
  'In the morning, the city streets were empty.',
  'Slowly, carefully, she took the last corner.',
  'He packed water, snacks, a map and a torch.',
  'If you make a mistake, fix it and keep going.',
  'The forest was cold, quiet and full of mist.',
]
const QUESTIONS = [
  "Isn't it time we started?",
  "What's the fastest lap you've ever done?",
  "We're almost there, aren't we?",
  "Who's driving the blue car today?",
  "Don't look down at the keys.",
  "Can you hear the crowd? They're cheering!",
  "It's your turn, so let's see what you've got.",
  "Why didn't the engine start?",
  "She'll win if she doesn't slow down.",
  "Where's the finish line? It's right there.",
]
const NUMBER_LINES = [
  (r) => `Lap ${num(r, 2, 9)} took ${num(r, 61, 99)} seconds.`,
  (r) => `The car reached ${num(r, 180, 340)} km/h on the straight.`,
  (r) => `We drove ${num(r, 12, 980)} miles in ${num(r, 2, 14)} hours.`,
  (r) => `Room ${num(r, 100, 499)} is on floor ${num(r, 1, 9)}.`,
  (r) => `The race starts at ${num(r, 1, 12)}:${String(num(r, 0, 5) * 10).padStart(2, '0')} on day ${num(r, 1, 30)}.`,
  (r) => `Car ${num(r, 1, 99)} finished in place ${num(r, 1, 4)}.`,
  (r) => `It costs $${num(r, 5, 950)} for ${num(r, 2, 12)} tickets.`,
  (r) => `The year ${num(r, 1950, 2030)} had ${num(r, 12, 24)} races.`,
]
const SYMBOL_LINES = [
  'Note: brake early; turn late; exit fast!',
  'The pit wall shouted "Box, box, box!" over the radio.',
  'Fuel (full) + tyres (new) = a happy driver.',
  'Score: 3-1 to the home team; what a game!',
  'Send it to pit@crew.example - not to the old address.',
  'Is 50% enough? No - aim for 100%!',
  'Rules: (1) be kind; (2) type fast; (3) have fun.',
  'The sign said "SLOW DOWN" in big, bold letters.',
  'Use #tags and @names carefully: they matter.',
  'Wait... was that 7/10 or 10/10? Check again!',
]

export const LEVELS = [
  { n: 1, title: 'Home row', desc: 'Words from the middle row only: a s d f g h j k l.', wpm: 15, accuracy: 85, reward: 10, minChars: 80, text: (r) => words(HOME_ROW, 22, r) },
  { n: 2, title: 'Top row', desc: 'Lowercase words using the top and middle rows.', wpm: 20, accuracy: 88, reward: 15, minChars: 90, text: (r) => words(UPPER_HOME, 22, r) },
  { n: 3, title: 'Common words', desc: 'Everyday words across the whole keyboard.', wpm: 25, accuracy: 90, reward: 20, minChars: 100, text: (r) => words(COMMON, 26, r) },
  { n: 4, title: 'Capitals', desc: 'Short sentences with names and capital letters. Use Shift!', wpm: 28, accuracy: 90, reward: 30, minChars: 90, text: (r) => sentences(CAPITALS, 4, r) },
  { n: 5, title: 'Commas', desc: 'Longer sentences with commas and full stops.', wpm: 32, accuracy: 92, reward: 40, minChars: 120, text: (r) => sentences(COMMAS, 4, r) },
  { n: 6, title: "Apostrophes & questions", desc: "Contractions like don't and it's, plus question marks.", wpm: 35, accuracy: 92, reward: 50, minChars: 110, text: (r) => sentences(QUESTIONS, 4, r) },
  { n: 7, title: 'Numbers', desc: 'Sentences full of numbers, times and prices.', wpm: 35, accuracy: 92, reward: 65, minChars: 100, text: (r) => shuffle(NUMBER_LINES, r).slice(0, 4).map((f) => f(r)).join(' ') },
  { n: 8, title: 'Full paragraph', desc: 'A complete race paragraph.', wpm: 40, accuracy: 94, reward: 80, minChars: 150, text: (r) => pick(PARAGRAPHS, r) },
  { n: 9, title: 'Symbols', desc: 'Punctuation and symbols: ; : " ( ) - ! @ # % / +', wpm: 40, accuracy: 94, reward: 100, minChars: 120, text: (r) => sentences(SYMBOL_LINES, 4, r) },
  { n: 10, title: 'Endurance', desc: 'Two paragraphs back to back. Stay sharp to the end.', wpm: 45, accuracy: 95, reward: 150, minChars: 330, text: (r) => shuffle(PARAGRAPHS, r).slice(0, 2).join(' ') },
]

export const levelByN = (n) => LEVELS.find((l) => l.n === n) || null
export const makeLevelText = (n, rand = Math.random) => levelByN(n).text(rand)

/** Words per minute from characters typed and milliseconds taken. */
export const wpmOf = (chars, ms) => (ms > 0 ? Math.round(chars / 5 / (ms / 60000)) : 0)
export const MAX_PRACTICE_WPM = 250

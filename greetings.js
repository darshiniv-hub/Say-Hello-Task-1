// The greetings Say Hello shows, and the small functions the screen uses to make its words. Nothing in this
// file draws anything on the screen, so check.mjs can test it on your computer, without a phone.

// Ways to say hello, in English and in languages of India, written in English letters.
export const GREETINGS = [
  { word: 'Hello', language: 'English' },
  { word: 'Namaste', language: 'Hindi' },
  { word: 'Vanakkam', language: 'Tamil' },
  { word: 'Namaskara', language: 'Kannada' },
  { word: 'Namaskaram', language: 'Malayalam' },
  { word: 'Nomoshkar', language: 'Bengali' },
  { word: 'Sat Sri Akal', language: 'Punjabi' },
  { word: 'Kem cho', language: 'Gujarati' },
  { word: 'Namaskar', language: 'Marathi' },
];

// Done for you, as a model: the line under the message, such as "That is hello in Tamil."
export function languageLine(greeting) {
  return `That is hello in ${greeting.language}.`;
}

// TODO 1: the place (index) of the next greeting in a list of count greetings. After the last one
// (count - 1), it goes back to the first one (0). nextIndex(0, 9) is 1, and nextIndex(8, 9) is 0.
export function nextIndex(index, count) {
  return (index + 1) % count;
}

// TODO 2: the message on the card, made from the greeting and the first word of the name:
// messageFor('Meera Pillai', { word: 'Vanakkam', language: 'Tamil' }) is 'Vanakkam! I am Meera.'
// Spaces before or after the name do not count, and with no name at all it is just 'Vanakkam!'.
export function messageFor(name, greeting) {
  const firstName = name.trim().split(/\s+/)[0];
  return firstName
    ? `${greeting.word}! I am ${firstName}.`
    : `${greeting.word}!`;
}

// TODO 3: the small line under the button. countText(0) is 'Tap the button to say hello another way.',
// countText(1) is 'Said hello 1 time.' and countText(4) is 'Said hello 4 times.'
export function countText(count) {
  return count === 0
    ? 'Tap the button to say hello another way.'
    : `Said hello ${count} ${count === 1 ? 'time' : 'times'}.`;
}

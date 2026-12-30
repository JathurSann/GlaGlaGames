export const EMOJIS = ['🐸', '🦊', '😎', '🐙', '🤠', '👽', '🐼', '🦄', '👻', '🤖', '🐯', '🍒', '🦁', '🐨', '🐧', '🦖', '🌵', '🍕'];
const FONDS: Record<string, string> = {
  '🦊': '#3E1530', '😎': '#8C6579', '🐙': '#51183D', '🤠': '#8C4B70', '👽': '#631A48', '🐸': '#761E54',
  '🐼': '#761E54', '🦄': '#3E1530', '👻': '#8C6579', '🤖': '#51183D', '🐯': '#8C4B70', '🍒': '#631A48',
  '🦁': '#51183D', '🐨': '#8C4B70', '🐧': '#761E54', '🦖': '#3E1530', '🌵': '#631A48', '🍕': '#8C6579',
};
export const fondEmoji = (e: string) => FONDS[e] ?? '#51183D';
/** Un emoji que personne n'a encore. */
export const emojiLibre = (pris: string[]) => EMOJIS.find((e) => !pris.includes(e)) ?? EMOJIS[pris.length % EMOJIS.length];

/** "the United Kingdom", but "Russia": a country's name as it reads inside a sentence. */
export const inSentence = (name: string) =>
  /^(United |Netherlands|Philippines|Bahamas|Gambia|Maldives|Marshall|Solomon|Comoros|Seychelles|Democratic Republic|Republic of|Dominican Republic|Central African|Cayman|British Virgin|Turks|Cook Islands|Faroe|Isle of Man|US Virgin)/.test(name) ? `the ${name}` : name;

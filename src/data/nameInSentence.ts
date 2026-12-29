const TAKES_THE = /^(Central African|Democratic Republic|Republic of|Dominican Republic|Comoros|Maldives|Philippines|Seychelles|Isle of|Bahamas|United |Netherlands|US |British |.* Islands$)/;

/** A country's name inside a sentence: "the Bahamas", "the Gambia", "Panama". */
export const nameInSentence = (name: string) => (TAKES_THE.test(name) ? `the ${name}` : name.replace(/^The /, "the "));
/** Any text, at the start of a sentence. */
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

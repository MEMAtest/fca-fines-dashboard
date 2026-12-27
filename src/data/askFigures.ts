import { FIRST_YEAR } from "./ask.js";

/** Reads the years and amounts in a question, whichever way they are written. */
const NUMBER_WORDS: Record<string, number> = { a: 1, one: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, eighteen: 18, twenty: 20, thirty: 30 };
const EVENTS: Record<string, number> = { "financial crisis": 2008, "credit crunch": 2008, "banking crisis": 2008, pandemic: 2020, covid: 2020, "covid-19": 2020, "brexit referendum year": 2016, "brexit referendum": 2016, "brexit vote": 2016, lockdown: 2020, brexit: 2020, millennium: 2000 };
const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const YEAR = "((?:19|20)\\d\\d)";
export const CUT = " ¦ ";

export function readDates(input: string, now: number, notes: string[], month = 12, before: number[] = []) {
  const years = new Set<number>();
  const range = (from: number, to: number) => {
    for (let year = Math.max(from, FIRST_YEAR); year <= Math.min(to, now); year++) years.add(year);
    return CUT;
  };
  let error = "";
  const both = (from: string, to: string) => {
    if (+from > +to || +to > now) error = +to > now ? "Choose a year up to " + now + "." : "Check the year range.";
    return range(+from, +to);
  };
  const whole = (part: string) => {
    const note = `I can filter by year but not by ${part}, so this covers whole years.`;
    if (!notes.includes(note)) notes.push(note);
  };
  const COUNT = `(\\d{1,3}|${Object.keys(NUMBER_WORDS).join("|")})`;
  const count = (value?: string) => (value ? (NUMBER_WORDS[value] ?? Number(value)) : 0);
  let text = input;
  const each = (pattern: string, read: (...groups: string[]) => string) => {
    text = text.replace(new RegExp("\\b" + pattern + "(?!\\w)", "g"), (_, ...rest) => read(...rest.slice(0, -2)));
  };
  const pair = (year: string) => String((+year <= now % 100 ? 2000 : 1900) + +year);
  // "Since 08", "19/20".
  text = text.replace(/\b(since|from|before|after|in|until|during) (\d\d)(?=$|[,?¦]| ?¦| (?:to|until|but|onwards?|for|by)\b)/g, (_, word, year) => `${word} ${pair(year)}`)
    .replace(/(?<![\d/£$€.])(\d\d)\/(\d\d)(?![\d/])/g, (all, from, to) => ((+from + 1) % 100 === +to ? `${pair(from)} to ${pair(to)}` : all));
  // Follow-ups such as "the year before" count from the years already on screen.
  if (before.length) {
    const [first, last] = [before[0], before[before.length - 1]];
    const upTo = (from: number, to: number) => {
      if (from > now) error = `There is nothing after ${now} yet.`;
      return range(from, to);
    };
    each(`(?:the |a )?${COUNT} (?:of )?years (?:before|earlier|prior|previously)(?: (?:that|then))?(?! \\d)`, (n) => upTo(first - count(n), first - 1));
    each(`(?:the |a )?${COUNT} (?:of )?years (?:after|later|following)(?: (?:that|then))?(?! \\d)`, (n) => upTo(last + 1, last + count(n)));
    each("(?:the )?(?:previous year|prior year|year before(?! last)|preceding year)", () => upTo(first - 1, first - 1));
    each("(?:the )?(?:following year|next year|year after)", () => upTo(last + 1, last + 1));
    each("(?:before (?:that|then)|earlier than that|earlier years|any earlier|earlier ones)", () => upTo(FIRST_YEAR, first - 1));
    each("(?:after (?:that|then)|later years|any later|later ones|more recent years)", () => upTo(last + 1, now));
    each("(?:since then|from then(?: on| onwards| until now| to now)?|(?:any|anything|others?|more) since(?! \\w))", () => range(last, now));
  }
  text = text.replace(/\b(?:no|not) earlier than\b/g, "since").replace(/\b(?:no|not) later than\b/g, "until")
    .replace(/\b(?:since )?(?:the )?(?:start|beginning) of (?:the|this) decade\b/g, "this decade").replace(/\bhalf (?:a )?decade\b/g, "5 years")
    .replace(/\b(?:the )?(noughties|nineties|eighties)\b/g, (_, name) => `the ${{ noughties: "2000s", nineties: "1990s", eighties: "1980s" }[name as "noughties"]}`)
    .replace(/(?<![\w])'(\d\d)\b/g, (_, year) => (+year <= now % 100 ? "20" : "19") + year)
    .replace(/\b(?:the )?year just (?:gone|past|passed)\b/g, "last year").replace(/\bgoing back (?=\S+ years\b)/g, "last ")
    .replace(/\b(?:first|second|back|front|latter|other|last) half of (?:the )?(?=(?:19|20)\d0s\b)/g, () => (whole("part of a decade"), ""))
    .replace(/\b(?:early|mid|late)[- ](?:the )?(?=(?:19|20)\d0s\b)/g, () => (whole("part of a decade"), ""));
  // "Since the financial crisis."
  text = text.replace(new RegExp(`\\b(since|before|after|during) (?:the )?(?:global |last |great )?(${Object.keys(EVENTS).sort((a, b) => b.length - a.length).join("|")})\\b`, "g"), (_, word, event) => {
    notes.push(`I took the ${event} as ${EVENTS[event]}.`);
    return `${word === "during" ? "in" : word === "after" ? "since" : word} ${EVENTS[event]}`;
  });
  // Months and quarters: keep the year they belong to, and say so.
  const part = `(?:(?:the )?(?:q[1-4]|h[12]|(?:first|second|third|fourth|last) (?:quarter|half))(?: of)?|(?:start|end|middle|beginning) of|(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?)?(?:${MONTHS})(?: \\d{1,2}(?:st|nd|rd|th)?,?)?)`;
  text = text.replace(new RegExp(`\\b(?:(before|until|till|up to|prior to|by) |(after) )?(?:between )?${part}(?: (?:and|to|or|-) ${part})?,? (?=${YEAR})`, "g"), (_, until, after) => (whole("month or quarter"), until ? "until " : after ? "since " : ""));
  each(`(?:in|during|since|last|this|before|after) (?:${MONTHS})`, () => (whole("month"), CUT));
  each(`(since|from|after) ${YEAR},? (?:and |but |or )?(?:only )?(before|until|till|up to|prior to) ${YEAR}`, (start, from, end, to) => both(String(+from + +(start === "after")), String(+to - +/before|prior/.test(end))));
  each(`(?:between|from) ${YEAR} (?:and|to|until|through|-) ${YEAR}`, both);
  each(`${YEAR}[-–/](\\d\\d?)`, (from, to) => both(from, from.slice(0, 4 - to.length) + to));
  each(`${YEAR} ?(?:-|–|—|to|through|until) ?${YEAR}`, both);
  each(`(?:since|starting in|from) (?:the start of )?${YEAR}(?: onwards?| on)?`, (from) => +from > now ? ((error = "Choose a year up to " + now + "."), CUT) : range(+from, now));
  each(`${YEAR} (?:onwards?|to date|to now|to today|to present|until now)`, (from) => range(+from, now));
  each(`after ${YEAR}`, (from) => +from >= now ? ((error = "Choose a year up to " + now + "."), CUT) : range(+from + 1, now));
  each(`(?:before|prior to|earlier than|pre)[ -]?${YEAR}`, (to) => range(FIRST_YEAR, +to - 1));
  each(`(?:until|till|up to|up until|by the end of) ${YEAR}`, (to) => range(FIRST_YEAR, +to));
  each(`(?:the )?${YEAR.replace("\\d\\d)", "\\d)")}0s`, (decade) => range(+(decade + "0"), +(decade + "9")));
  each(`(?:in |over |during |for )?(?:the )?(?:last|past|previous) (?:${COUNT} )?decades?`, (n) => range(now - 10 * (count(n) || 1) + 1, now));
  each(`(?:about |around )?${COUNT} years? ago`, (n) => range(now - count(n), now - count(n)));
  each(`(?:in |over |during |for )?(?:the )?(?:last|past|previous|recent) (?:${COUNT} (?:of )?)?(?:years|yrs)`, (n) => range(now - (count(n) || 3) + 1, now));
  each(`(?:in |over |during |for )?(?:the )?(?:last|past|previous) (?:${COUNT} |few )months`, (n) => (whole("month"), range(now - Math.max(0, Math.ceil(((count(n) || 3) - month) / 12)), now)));
  each("(?:in |during |for )?(?:the )?(?:last|past|previous) (?:tax|financial|fiscal|calendar|full) year", () => (whole("part of a year"), range(now - 1, now - 1)));
  each("(?:in |during |of )?this century", () => range(2000, now));
  each(`(?:in |during )?this decade`, () => range(now - (now % 10), now));
  each(`(?:last|past|previous|prior) (?:year|yr)`, () => range(now - 1, now - 1));
  each(`(?:the )?year before last`, () => range(now - 2, now - 2));
  each(`(?:so far )?(?:this year|the current year|year to date|ytd)(?: so far)?`, () => range(now, now));
  each(`(?:this|last|past|in the last|in the past) (?:month|week|quarter|few months|few weeks|\\d+ (?:months|weeks|days))`, () => (whole("month or week"), range(now, now)));
  each(YEAR, (year) => {
    if (+year > now) error = "Choose a year up to " + now + ".";
    return range(+year, +year);
  });
  if (/\b(?:last|past|previous) (?:\S+ ){0,2}(?:years?|months?|decades?|weeks?|days?)\b|\bago\b|\bcentury\b|\b(?:last|this|past) (?:summer|winter|spring|autumn|christmas)\b|\byesterday\b|\bthe other (?:year|month|week|day)\b|\byears (?:before|earlier|later|after)\b/.test(text)) notes.push("I couldn’t work out the dates, so they are not part of this answer.");
  return { text, years: [...years].sort((a, b) => a - b), error };
}

const SPOKEN: Record<string, string> = { "half a": "0.5", ten: "10", twenty: "20", thirty: "30", forty: "40", fifty: "50", "a hundred": "100", "one hundred": "100", hundred: "100", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };

const TENS: Record<string, number> = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
const UNITS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
/** Years as a phone writes them down: "twenty twenty three", "two thousand and eight". */
export const spokenYears = (text: string) => text
  .replace(new RegExp(`\\btwenty (${Object.keys(TENS).join("|")})(?:[ -](${Object.keys(UNITS).join("|")}))?\\b(?! (?:thousand|million|billion))`, "g"), (_, ten, unit) => String(2000 + TENS[ten] + (unit ? UNITS[unit] : 0)))
  .replace(new RegExp(`\\btwo thousand(?: and)?(?: (${[...Object.keys(TENS), ...Object.keys(UNITS)].join("|")}))?\\b(?! (?:pounds|quid))`, "g"), (_, rest) => String(2000 + (rest ? (TENS[rest] ?? UNITS[rest]) : 0)));

export function readAmounts(sentence: string, notes: string[] = []) {
  const typed = sentence.replace(/\b(?:a |one )?quarter of a (million|billion)\b/g, (_, scale) => (scale === "million" ? "£250,000" : "£250m")).replace(/\bthree[- ]quarters of a (million|billion)\b/g, (_, scale) => (scale === "million" ? "£750,000" : "£750m"))
    .replace(/\b(over |above |at least |more than )?(?:in |into )?(?:the )?(five|six|seven|eight|nine)[- ]figures?\b/g, (_, over, digits) => {
      const from = 10 ** ({ five: 5, six: 6, seven: 7, eight: 8, nine: 9 }[digits as "six"] - 1);
      return over ? `at least £${from}` : `between £${from} and £${from * 10 - 1}`;
    });
  const input = typed.replace(new RegExp(`\\b(${Object.keys(SPOKEN).join("|")}) (?=(?:thousand|million|billion|mil|bn|grand|k)\\b|and [a-z0-9]+ (?:thousand|million|billion))`, "g"), (_, word) => SPOKEN[word] + " ");
  let minimum = 0, maximum = 0, atLeast = false, error = "";
  const scales: Record<string, number> = { k: 1e3, grand: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, mil: 1e6, million: 1e6, bn: 1e9, b: 1e9, billion: 1e9 };
  const amount = "(£|gbp|\\$|usd|€|eur)? ?(\\d[\\d,]*(?:\\.\\d+)?|a) ?(k|grand|thousand|mn|mil|million|m|bn|billion|b)?(?: (?:pounds?|gbp|quid|sterling|(dollars?|usd|euros?|eur)))?(?![\\w%])";
  const value = (sign: string, n: string, scale: string, unit: string, whole: string) => {
    const plain = !sign && !scale && !/pound|gbp|quid|sterling|dollar|euro/.test(whole);
    if (plain) return undefined;
    if (/[$€]|usd|eur/.test(sign ?? "") || unit) error = "I can only compare amounts in pounds. Try the amount in £.";
    return (n === "a" ? 1 : Number(n.replace(/,/g, ""))) * (scales[scale] ?? 1);
  };
  const spoken = input.replace(/(\d)\+ ?(k|thousand|mil|million|bn|billion)\b/g, "$1 $2+").replace(/\bnorth of (?=[£$€\da])/g, "over ").replace(/\bsouth of (?=[£$€\da])/g, "under ")
    .replace(/\b(?:no|not) (?:bigger|larger|higher|greater|more) than\b/g, "up to").replace(/\b(?:no|not) (?:smaller|lower|less) than\b/g, "at least").replace(/\b(?:in|into|worth) (?:the )?millions\b/g, "at least £1m");
  let text = spoken.replace(new RegExp(`(?:\\b(?:between|from) |(?=[£$€]))${amount} ?(?:and|up to|to|-|–|—) ?${amount}`, "g"), (whole, s1, n1, k1, u1, s2, n2, k2, u2) => {
    const high = value(s2 || s1, n2, k2, u2, whole), low = value(s1 || s2, n1, k1 ?? k2, u1, whole);
    if (high === undefined || low === undefined) return whole;
    [minimum, maximum, atLeast] = [low, high, true];
    return CUT;
  });
  text = text.replace(new RegExp(`(?:\\b(not (?:over|above|more than)|not (?:under|below|less than)|over|above|more than|greater than|larger than|bigger than|higher than|exceeding|in excess of|at least|minimum of|no less than|under|below|less than|smaller than|lower than|up to|at most|no more than|maximum of)|([<>]))\\s*${amount}`, "g"), (whole, word, mark, sign, n, scale, unit) => {
    if (Number(n) === 0) return CUT;
    const v = value(sign, n, scale, unit, whole);
    if (v === undefined) return whole;
    if (mark === "<" || /^(?:not (?:over|above|more)|under|below|less|smaller|lower|up|at most|no more|maximum)/.test(word ?? "")) maximum = v;
    else [minimum, atLeast] = [v, /^(?:at least|minimum|no less|not)/.test(word ?? "")];
    return CUT;
  });
  text = text.replace(new RegExp(`${amount} (?:or more|or over|and above|and over|plus)\\b|${amount}\\+`, "g"), (whole, s1, n1, k1, u1, s2, n2, k2, u2) => {
    const v = value(s1 ?? s2, n1 ?? n2, k1 ?? k2, u1 ?? u2, whole);
    if (v === undefined) return whole;
    [minimum, atLeast] = [v, true];
    return CUT;
  });
  if (/\b(?:multi[- ]?million|million[- ]pound)\b/.test(text)) {
    [minimum, atLeast] = [minimum || 1e6, true];
    text = text.replace(/\b(?:multi[- ]?million(?:[- ]pound)?|million[- ]pound)\b/g, CUT);
  }
  // "Over $1 million... I mean pounds."
  const unused = text.match(/(?:£ ?\d[\d,.]*|\b\d[\d,.]*(?= ?(?:k|m|mn|mil|bn|million|billion|thousand|pounds|quid)\b)) ?(?:k|m|mn|mil|bn|million|billion|thousand)?\b/);
  if (unused && !error) {
    text = text.replace(unused[0], CUT);
    notes.push(`I can use amounts such as “over £1m” or “£1m to £5m”. I didn’t use “${unused[0].trim()}”.`);
  }
  if (error && /\b(?:i mean|meant|in|make that) (?:pounds|sterling|gbp)\b/.test(input)) error = "";
  return { text, minimum, maximum, atLeast, error };
}

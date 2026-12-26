/** "1 fine", "22 fines". */
export function plural(count: number, noun: string) {
  return `${count.toLocaleString("en-GB")} ${noun}${count === 1 ? "" : "s"}`;
}

// Rupee amounts in words, the Indian way (thousand, lakh, crore).
const ONES = [
  "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function words(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(" ");
  for (const [size, name] of [[10_000_000, "crore"], [100_000, "lakh"], [1000, "thousand"], [100, "hundred"]] as const) {
    if (n >= size) return [words(Math.floor(n / size)), name, words(n % size)].filter(Boolean).join(" ");
  }
  return "";
}

export function amountInWords(amount: number): string {
  const total = Math.round(Math.max(amount, 0) * 100);
  const rupees = Math.floor(total / 100);
  const paise = total % 100;
  return `${words(rupees) || "zero"}${paise ? ` and ${words(paise)} paise` : ""} only`;
}

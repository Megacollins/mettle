const numbersIn = (text: string) => (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, ""));

const ADVICE =
  /\b(you should (?:buy|sell|hold|invest)|(?:buy|sell|hold) (?:now|it now|more)|i(?:'d| would)? recommend|(?:will|is going to) (?:rise|fall|recover|rally|crash|go (?:up|down)))\b/i;

/** True when every number in `text` also appears in `facts`, and nothing reads like advice or a forecast. */
export function passesChecks(text: string, facts: string): boolean {
  const allowed = new Set(numbersIn(facts));
  const sentences = text.split(/[.!?](?:\s|$)/).filter((s) => s.trim()).length;
  return (
    text.length > 40 &&
    text.length < 900 &&
    sentences >= 2 &&
    sentences <= 5 &&
    numbersIn(text).every((n) => allowed.has(n)) &&
    !ADVICE.test(text)
  );
}

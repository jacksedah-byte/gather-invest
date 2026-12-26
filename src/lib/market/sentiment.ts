/** Transparent word-count sentiment for headlines. A rough signal: it does not understand context or sarcasm. */
const POS = "gain gains rise rises rose surge surges jump jumps beat beats record profit profits growth grows grew upgrade upgraded strong strengthens expands expansion rally rallies recover recovery wins approval approves outperform dividend higher boost boosts improves".split(" ");
const NEG = "loss losses fall falls fell drop drops plunge plunges miss misses decline declines cut cuts downgrade downgraded weak weakens fraud probe lawsuit default bankruptcy layoffs warning warns slump slumps suspended suspension delist delisted fine fined lower inflation recession crisis".split(" ");
const NOT = new Set(["not", "no", "never", "without", "fails"]);
export function sentiment(text: string): { label: "positive" | "neutral" | "negative"; score: number } {
  const w = text.toLowerCase().match(/[a-z']+/g) ?? []; let p = 0, n = 0;
  w.forEach((x, i) => { const flip = NOT.has(w[i - 1]); if (POS.includes(x)) flip ? n++ : p++; else if (NEG.includes(x)) flip ? p++ : n++; });
  const score = p + n ? (p - n) / (p + n) : 0; return { label: score > 0.2 ? "positive" : score < -0.2 ? "negative" : "neutral", score };
}

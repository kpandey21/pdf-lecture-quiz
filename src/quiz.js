// Pure quiz-generation logic. No DOM or PDF code lives here, so this module
// can be unit-tested in Node and reused by any UI.

const STOPWORDS = new Set(`
a about above after again against all am an and any are as at be because been before
being below between both but by can cannot could did do does doing down during each
few for from further had has have having he her here hers herself him himself his how
i if in into is it its itself let me more most my of off on once only or other our
ours ourselves out over own same she should so some such than that the their theirs
them themselves then there these they this those through to too under until up very
was we were what when where which while who whom why will with would you your yours
yourself yourselves also one two first second used using use may might must shall
often many much however therefore thus hence example examples figure table chapter
section page lecture notes note following given known called
`.trim().split(/\s+/));

export function mulberry32(seed = 42) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeText(text = "") {
  return String(text)
    .replace(/\u00ad/g, "")
    .replace(/-\n(?=[a-z])/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Split extracted PDF text into usable sentences.
 * @param {Array<{page:number, text:string}>|string} pages
 * @returns {Array<{page:number, text:string}>}
 */
export function extractSentences(pages) {
  const pageList = typeof pages === "string" ? [{ page: 1, text: pages }] : pages;
  const sentences = [];

  for (const { page, text } of pageList ?? []) {
    const clean = normalizeText(text)
      .replace(/\bPage \d+(?: of \d+)?\b/gi, " ")
      .replace(/https?:\/\/\S+/g, " ");

    // Protect common abbreviations before splitting on sentence punctuation.
    const protectedText = clean
      .replace(/\b(e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Ms|Prof|Fig|Eq|No)\./gi, "$1<dot>");

    const parts = protectedText.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [];
    for (const part of parts) {
      const sentence = part.replaceAll("<dot>", ".").trim();
      const words = sentence.split(/\s+/).filter(Boolean);
      if (sentence.length < 45 || sentence.length > 300) continue;
      if (words.length < 7 || words.length > 45) continue;
      if (!/[a-z]/i.test(sentence)) continue;
      const digitRatio = (sentence.match(/\d/g) ?? []).length / sentence.length;
      if (digitRatio > 0.18) continue;
      if (/^(references|bibliography|copyright|all rights reserved)\b/i.test(sentence)) continue;
      sentences.push({ page: page ?? 1, text: sentence });
    }
  }

  // Remove exact and near-exact duplicates while preserving order.
  const seen = new Set();
  return sentences.filter(({ text }) => {
    const key = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function wordsIn(text) {
  return text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? [];
}

export function termFrequencies(sentences) {
  const frequencies = new Map();
  for (const { text } of sentences) {
    for (const word of new Set(wordsIn(text))) {
      if (STOPWORDS.has(word) || word.length < 5) continue;
      frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
    }
  }
  return frequencies;
}

const DEFINITION_PATTERN =
  /^([A-Z][A-Za-z0-9 /&()'’-]{1,58}?)\s+(is|are|refers to|means|describes|denotes)\s+(.{12,})$/;
const COLON_PATTERN = /^([A-Z][A-Za-z0-9 /&()'’-]{1,48}?):\s+(.{12,})$/;

export function parseDefinition(sentence) {
  const clean = sentence.replace(/[.!?]+$/, "").trim();
  const match = clean.match(DEFINITION_PATTERN) ?? clean.match(COLON_PATTERN);
  if (!match) return null;

  // "A stack is ..." reads naturally in a question as "What is a stack?"
  const term = match[1].trim().replace(/^(A|An|The)\s+/, (article) => article.toLowerCase());
  const definition = (match[3] ?? match[2]).trim();
  const termWords = term.split(/\s+/);
  if (termWords.length > 6 || STOPWORDS.has(term.toLowerCase())) return null;
  if (/^(it|this|that|there|they|he|she|we|you)$/i.test(term)) return null;
  return { term, definition };
}

function capitalizedPhrases(sentence) {
  const phrases = sentence.match(/\b(?:[A-Z][a-z]+(?:\s+(?:of|the|and|for)\s+|\s+)?){1,4}[A-Z][a-z]+\b/g) ?? [];
  return phrases
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase.length >= 5 && !/^(The|A|An|In|On|For|This|That)\b/.test(phrase));
}

function quotedTerms(sentence) {
  return [...sentence.matchAll(/["“]([^"”]{3,50})["”]/g)].map((match) => match[1].trim());
}

const GENERIC_TERMS = new Set([
  "approach", "concept", "condition", "data", "form", "function", "information",
  "input", "method", "number", "output", "principle", "problem", "process",
  "result", "solution", "structure", "system", "technique", "type", "value",
  "values",
  // Common lecture verbs make poor fill-in-the-blank answers.
  "allows", "calls", "contains", "depends", "divides", "explores", "follows",
  "gives", "includes", "increases", "makes", "maps", "means", "occurs",
  "prevents", "provides", "represents", "requires", "shows", "stores", "using",
]);

function candidateTerms(sentence, frequencies) {
  const candidates = new Map();
  const add = (term, score) => {
    const clean = term.trim().replace(/[.,;:!?]+$/, "");
    if (clean.length < 4 || STOPWORDS.has(clean.toLowerCase())) return;
    if (GENERIC_TERMS.has(clean.toLowerCase())) return;
    if (!sentence.toLowerCase().includes(clean.toLowerCase())) return;
    candidates.set(clean.toLowerCase(), {
      term: clean,
      score: Math.max(score, candidates.get(clean.toLowerCase())?.score ?? 0),
    });
  };

  const definition = parseDefinition(sentence);
  if (definition) add(definition.term, 20);
  for (const phrase of capitalizedPhrases(sentence)) add(phrase, 8);
  for (const term of quotedTerms(sentence)) add(term, 9);
  for (const word of new Set(wordsIn(sentence))) {
    if (word.length >= 5 && !STOPWORDS.has(word)) {
      // Plain words only make good blanks when the lecture repeats them,
      // which is a signal that they are key terms rather than filler.
      const frequency = frequencies.get(word) ?? 0;
      if (frequency >= 2) add(word, 2 + Math.min(frequency, 8));
    }
  }

  return [...candidates.values()].sort((a, b) => b.score - a.score);
}

function scoreSentence(sentence, frequencies) {
  const definition = parseDefinition(sentence.text);
  let score = definition ? 30 : 0;
  score += capitalizedPhrases(sentence.text).length * 4;
  score += quotedTerms(sentence.text).length * 5;

  for (const word of new Set(wordsIn(sentence.text))) {
    const frequency = frequencies.get(word) ?? 0;
    if (frequency >= 2 && frequency <= 12) score += Math.min(frequency, 6);
  }

  const idealLength = 130;
  score -= Math.abs(sentence.text.length - idealLength) / 25;
  if (/\b(because|therefore|however|whereas|although|important|key|main|result)\b/i.test(sentence.text)) {
    score += 4;
  }
  return score;
}

function uniqueOptions(correct, pool, random, count = 4) {
  const correctKey = correct.toLowerCase();
  const distractors = [];
  const seen = new Set([correctKey]);

  // Prefer distractors with a similar shape/length so the answer is not obvious.
  const shapePenalty = (option) => {
    let penalty = Math.abs(option.length - correct.length);
    if (option.includes(" ") !== correct.includes(" ")) penalty += 40;
    if (/^[A-Z]/.test(option) !== /^[A-Z]/.test(correct)) penalty += 15;
    return penalty;
  };
  const ranked = shuffle(pool, random).sort(
    (a, b) => shapePenalty(a) - shapePenalty(b),
  );

  for (const option of ranked) {
    const key = option.toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    if (key.includes(correctKey) || correctKey.includes(key)) continue;
    seen.add(key);
    distractors.push(option.trim());
    if (distractors.length === count - 1) break;
  }

  if (distractors.length < count - 1) return null;
  const options = shuffle([correct, ...distractors], random);
  return { options, answerIndex: options.indexOf(correct) };
}

function blankOut(sentence, term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return sentence.replace(new RegExp(`\\b${escaped}\\b`, "i"), "_____");
}

function capitalizeFirst(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Generate multiple-choice questions from extracted lecture text.
 * The generator is extractive: every correct answer and explanation comes
 * directly from the supplied notes, rather than being invented by a model.
 *
 * @param {Array<{page:number, text:string}>|string} pages
 * @param {{count?:number, seed?:number}} options
 */
export function generateQuiz(pages, { count = 10, seed = Date.now() % 2147483647 } = {}) {
  const random = mulberry32(seed);
  const sentences = extractSentences(pages);
  const frequencies = termFrequencies(sentences);

  const definitions = sentences
    .map((sentence) => ({ sentence, parsed: parseDefinition(sentence.text) }))
    .filter(({ parsed }) => parsed);

  const termPool = new Map();
  for (const sentence of sentences) {
    for (const { term } of candidateTerms(sentence.text, frequencies)) {
      termPool.set(term.toLowerCase(), term);
    }
  }
  for (const { parsed } of definitions) termPool.set(parsed.term.toLowerCase(), parsed.term);

  const rankedSentences = sentences
    .map((sentence) => ({ sentence, score: scoreSentence(sentence, frequencies) }))
    .sort((a, b) => b.score - a.score);

  const questions = [];
  const usedAnswers = new Set();
  const usedSentences = new Set();

  const addQuestion = (question) => {
    const answerKey = question.options[question.answerIndex].toLowerCase();
    if (usedAnswers.has(answerKey)) return false;
    usedAnswers.add(answerKey);
    usedSentences.add(question.sourceSentence);
    questions.push({ id: questions.length + 1, ...question });
    return true;
  };

  // Pass 1: definition questions, the clearest questions lecture notes support.
  for (const { sentence, parsed } of shuffle(definitions, random)) {
    if (questions.length >= Math.ceil(count * 0.6)) break;
    const definitionPool = definitions
      .filter(({ parsed: other }) => other.term.toLowerCase() !== parsed.term.toLowerCase())
      .map(({ parsed: other }) => capitalizeFirst(other.definition));
    const built = uniqueOptions(capitalizeFirst(parsed.definition), definitionPool, random);
    if (!built) continue;
    addQuestion({
      type: "definition",
      prompt: `According to the notes, what is ${parsed.term}?`,
      ...built,
      explanation: sentence.text,
      sourcePage: sentence.page,
      sourceSentence: sentence.text,
    });
  }

  // Pass 2: fill-in-the-blank questions from the highest-value sentences.
  for (const { sentence } of rankedSentences) {
    if (questions.length >= count) break;
    if (usedSentences.has(sentence.text)) continue;

    const candidates = candidateTerms(sentence.text, frequencies)
      .filter(({ term }) => !usedAnswers.has(term.toLowerCase()));
    if (!candidates.length) continue;

    // A defined term is always the best blank; otherwise add a little
    // variety instead of always blanking the top-ranked term.
    const choice =
      candidates[0].score >= 20
        ? candidates[0]
        : candidates[Math.floor(random() * Math.min(3, candidates.length))];
    const answer = choice.term;
    const built = uniqueOptions(answer, [...termPool.values()], random);
    if (!built) continue;

    addQuestion({
      type: "fill-in-the-blank",
      prompt: `Fill in the blank: ${blankOut(sentence.text, answer)}`,
      ...built,
      explanation: sentence.text,
      sourcePage: sentence.page,
      sourceSentence: sentence.text,
    });
  }

  // Pass 3: use remaining definitions if the notes did not yield enough blanks.
  for (const { sentence, parsed } of definitions) {
    if (questions.length >= count) break;
    if (usedSentences.has(sentence.text)) continue;
    const definitionPool = definitions
      .filter(({ parsed: other }) => other.term.toLowerCase() !== parsed.term.toLowerCase())
      .map(({ parsed: other }) => capitalizeFirst(other.definition));
    const built = uniqueOptions(capitalizeFirst(parsed.definition), definitionPool, random);
    if (!built) continue;
    addQuestion({
      type: "definition",
      prompt: `According to the notes, what is ${parsed.term}?`,
      ...built,
      explanation: sentence.text,
      sourcePage: sentence.page,
      sourceSentence: sentence.text,
    });
  }

  return {
    questions: shuffle(questions, random).map((question, index) => ({ ...question, id: index + 1 })),
    stats: {
      sentencesFound: sentences.length,
      definitionsFound: definitions.length,
      termsFound: termPool.size,
      requested: count,
    },
  };
}

export function scoreQuiz(questions, answers) {
  const correct = questions.reduce(
    (total, question, index) => total + (answers[index] === question.answerIndex ? 1 : 0),
    0,
  );
  const total = questions.length;
  return {
    correct,
    total,
    percent: total ? Math.round((correct / total) * 100) : 0,
  };
}

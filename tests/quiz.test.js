import assert from "node:assert/strict";
import test from "node:test";

import {
  extractSentences,
  generateQuiz,
  parseDefinition,
  scoreQuiz,
} from "../src/quiz.js";

const lecturePages = [
  {
    page: 1,
    text: `
      A stack is a linear data structure that follows the last in, first out principle.
      A queue is a linear data structure that follows the first in, first out principle.
      Binary search is an algorithm that repeatedly divides a sorted search interval in half.
      Hashing is a technique that maps keys to positions in a table using a hash function.
    `,
  },
  {
    page: 2,
    text: `
      Recursion is a problem-solving method where a function calls itself on smaller inputs.
      A base case is the condition that stops recursive calls and prevents infinite recursion.
      Dynamic programming is an optimization method that stores answers to overlapping subproblems.
      A graph is a collection of vertices connected by edges in a network structure.
      Breadth-first search explores a graph level by level before moving to deeper vertices.
      Depth-first search explores one path deeply before backtracking to another path.
    `,
  },
];

test("extractSentences keeps page numbers and removes duplicates", () => {
  const sentences = extractSentences([
    ...lecturePages,
    { page: 3, text: lecturePages[0].text },
  ]);

  assert.equal(sentences.length, 10);
  assert.equal(sentences[0].page, 1);
  assert.equal(sentences.at(-1).page, 2);
});

test("parseDefinition extracts a term and its definition", () => {
  assert.deepEqual(
    parseDefinition("Binary search is an algorithm that divides a sorted interval in half."),
    {
      term: "Binary search",
      definition: "an algorithm that divides a sorted interval in half",
    },
  );
});

test("generateQuiz creates answerable multiple-choice questions from notes", () => {
  const { questions, stats } = generateQuiz(lecturePages, { count: 8, seed: 7 });

  assert.equal(questions.length, 8);
  assert.equal(stats.sentencesFound, 10);
  assert.ok(stats.definitionsFound >= 8);

  for (const question of questions) {
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options.map((option) => option.toLowerCase())).size, 4);
    assert.ok(question.answerIndex >= 0 && question.answerIndex < 4);
    assert.ok(question.sourcePage === 1 || question.sourcePage === 2);
    assert.ok(question.explanation.length > 20);
  }
});

test("generateQuiz is deterministic for a fixed seed", () => {
  const first = generateQuiz(lecturePages, { count: 6, seed: 123 }).questions;
  const second = generateQuiz(lecturePages, { count: 6, seed: 123 }).questions;
  assert.deepEqual(first, second);
});

test("scoreQuiz reports correct answers and percentage", () => {
  const { questions } = generateQuiz(lecturePages, { count: 5, seed: 9 });
  const answers = questions.map((question, index) =>
    index < 3 ? question.answerIndex : (question.answerIndex + 1) % 4,
  );

  assert.deepEqual(scoreQuiz(questions, answers), {
    correct: 3,
    total: 5,
    percent: 60,
  });
});

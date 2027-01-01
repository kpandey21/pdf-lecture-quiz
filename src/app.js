import { generateQuiz, scoreQuiz } from "./quiz.js";

const MAX_PDF_BYTES = 25 * 1024 * 1024;
const PDF_WORKER_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const sampleNotes = `
A stack is a linear data structure that follows the last in, first out principle.
A queue is a linear data structure that follows the first in, first out principle.
Binary search is an algorithm that repeatedly divides a sorted search interval in half.
Hashing is a technique that maps keys to positions in a table using a hash function.
A hash collision occurs when two different keys produce the same table position.
Recursion is a problem-solving method where a function calls itself on smaller inputs.
A base case is the condition that stops recursive calls and prevents infinite recursion.
Big O notation describes how an algorithm's running time grows as the input size increases.
A binary search tree is a tree where smaller keys are stored in the left subtree and larger keys are stored in the right subtree.
Dynamic programming is an optimization method that stores answers to overlapping subproblems so they are not recomputed.
A graph is a collection of vertices connected by edges, and it can represent networks such as roads or friendships.
Breadth-first search explores a graph level by level, which makes it useful for finding shortest paths in unweighted graphs.
Depth-first search explores one path as deeply as possible before backtracking to try another path.
Sorting algorithms arrange data in a defined order, and the best choice depends on input size, memory, and existing order.
Merge sort divides an array into halves, sorts each half recursively, and then merges the sorted halves together.
Quick sort chooses a pivot, partitions values around that pivot, and recursively sorts the resulting partitions.
`;

const elements = {
  setupView: document.querySelector("#setup-view"),
  quizView: document.querySelector("#quiz-view"),
  resultsView: document.querySelector("#results-view"),
  dropZone: document.querySelector("#drop-zone"),
  pdfInput: document.querySelector("#pdf-input"),
  fileName: document.querySelector("#file-name"),
  questionCount: document.querySelector("#question-count"),
  generateButton: document.querySelector("#generate-button"),
  status: document.querySelector("#status"),
  notesText: document.querySelector("#notes-text"),
  sampleButton: document.querySelector("#sample-button"),
  textButton: document.querySelector("#text-button"),
  quizSource: document.querySelector("#quiz-source"),
  questionProgress: document.querySelector("#question-progress"),
  progressBar: document.querySelector("#progress-bar"),
  questionType: document.querySelector("#question-type"),
  questionText: document.querySelector("#question-text"),
  options: document.querySelector("#options"),
  nextButton: document.querySelector("#next-button"),
  quitButton: document.querySelector("#quit-button"),
  scorePercent: document.querySelector("#score-percent"),
  scoreFraction: document.querySelector("#score-fraction"),
  scoreMessage: document.querySelector("#score-message"),
  scoreDetail: document.querySelector("#score-detail"),
  reviewList: document.querySelector("#review-list"),
  retakeButton: document.querySelector("#retake-button"),
  newQuizButton: document.querySelector("#new-quiz-button"),
};

const state = {
  file: null,
  sourceName: "Kiyoshi Quizes Your Class",
  questions: [],
  answers: [],
  currentIndex: 0,
};

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("error", isError);
}

function showView(view) {
  elements.setupView.classList.toggle("hidden", view !== "setup");
  elements.quizView.classList.toggle("hidden", view !== "quiz");
  elements.resultsView.classList.toggle("hidden", view !== "results");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function selectFile(file) {
  if (!file) return;
  const looksLikePdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  if (!looksLikePdf) {
    setStatus("That file does not look like a PDF. Please choose a .pdf file.", true);
    return;
  }
  if (file.size > MAX_PDF_BYTES) {
    setStatus("That PDF is larger than 25 MB. Please choose a smaller file.", true);
    return;
  }

  state.file = file;
  state.sourceName = file.name.replace(/\.pdf$/i, "");
  elements.fileName.textContent = file.name;
  elements.generateButton.disabled = false;
  setStatus("Ready. Choose how many questions you want, then generate the quiz.");
}

async function extractPdfPages(file) {
  if (!window.pdfjsLib) {
    throw new Error("The PDF reader could not load. Check your connection and refresh the page.");
  }

  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await window.pdfjsLib.getDocument({ data }).promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    setStatus(`Reading page ${pageNumber} of ${pdf.numPages}…`);
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    let text = "";
    let lastY = null;

    for (const item of content.items) {
      const y = item.transform?.[5];
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) text += "\n";
      text += `${item.str} `;
      if (item.hasEOL) text += "\n";
      lastY = y;
    }
    pages.push({ page: pageNumber, text });
  }

  return pages;
}

function startQuiz(pages, sourceName) {
  const requested = Number(elements.questionCount.value);
  const { questions, stats } = generateQuiz(pages, { count: requested });

  if (questions.length < 3) {
    throw new Error(
      "I could not find enough readable lecture sentences to build a quiz. " +
        "This often happens with scanned PDFs. Try a typed PDF, or paste the notes as text below.",
    );
  }

  state.questions = questions;
  state.answers = Array(questions.length).fill(null);
  state.currentIndex = 0;
  state.sourceName = sourceName;

  if (questions.length < requested) {
    setStatus(
      `Generated ${questions.length} questions from ${stats.sentencesFound} usable sentences. ` +
        "The notes did not contain enough distinct material for more.",
    );
  }

  renderQuestion();
  showView("quiz");
}

async function generateFromPdf() {
  if (!state.file) return;
  elements.generateButton.disabled = true;
  setStatus("Reading your PDF…");

  try {
    const pages = await extractPdfPages(state.file);
    const extractedCharacters = pages.reduce((total, page) => total + page.text.trim().length, 0);
    if (extractedCharacters < 300) {
      throw new Error(
        "This PDF contains very little selectable text, so it may be scanned images. " +
          "Run it through OCR first, or paste the lecture text below.",
      );
    }
    startQuiz(pages, state.sourceName);
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Something went wrong while reading that PDF.", true);
  } finally {
    elements.generateButton.disabled = !state.file;
  }
}

function generateFromText() {
  const text = elements.notesText.value.trim();
  if (text.length < 300) {
    setStatus("Paste a little more lecture text first — at least a few paragraphs.", true);
    return;
  }

  try {
    startQuiz([{ page: 1, text }], "Pasted lecture notes");
  } catch (error) {
    setStatus(error.message, true);
  }
}

function renderQuestion() {
  const question = state.questions[state.currentIndex];
  const total = state.questions.length;
  const selected = state.answers[state.currentIndex];

  elements.quizSource.textContent = state.sourceName;
  elements.questionProgress.textContent = `Question ${state.currentIndex + 1} of ${total}`;
  elements.progressBar.style.width = `${((state.currentIndex + 1) / total) * 100}%`;
  elements.questionType.textContent =
    question.type === "definition" ? "Definition" : "Fill in the blank";
  elements.questionText.textContent = question.prompt;
  elements.nextButton.textContent =
    state.currentIndex === total - 1 ? "See my score" : "Next question";
  elements.nextButton.disabled = selected === null;

  elements.options.replaceChildren(
    ...question.options.map((option, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `option-button${selected === index ? " selected" : ""}`;
      button.setAttribute("aria-pressed", String(selected === index));

      const letter = document.createElement("span");
      letter.className = "option-letter";
      letter.textContent = String.fromCharCode(65 + index);

      const label = document.createElement("span");
      label.textContent = option;

      button.append(letter, label);
      button.addEventListener("click", () => chooseAnswer(index));
      return button;
    }),
  );
}

function chooseAnswer(index) {
  state.answers[state.currentIndex] = index;
  renderQuestion();
}

function nextQuestion() {
  if (state.answers[state.currentIndex] === null) return;
  if (state.currentIndex < state.questions.length - 1) {
    state.currentIndex += 1;
    renderQuestion();
  } else {
    renderResults();
    showView("results");
  }
}

function scoreMessage(percent) {
  if (percent === 100) return "Perfect score.";
  if (percent >= 85) return "Excellent — you know this material.";
  if (percent >= 70) return "Good work. A quick review will lock it in.";
  if (percent >= 50) return "You are getting there. Review the misses below.";
  return "Good start. The review below is where the learning happens.";
}

function renderResults() {
  const score = scoreQuiz(state.questions, state.answers);
  elements.scorePercent.textContent = `${score.percent}%`;
  elements.scoreFraction.textContent = `${score.correct} / ${score.total}`;
  elements.scoreMessage.textContent = scoreMessage(score.percent);
  elements.scoreDetail.textContent =
    `You answered ${score.correct} of ${score.total} questions correctly from ${state.sourceName}.`;

  elements.reviewList.replaceChildren(
    ...state.questions.map((question, index) => {
      const selected = state.answers[index];
      const isCorrect = selected === question.answerIndex;
      const card = document.createElement("article");
      card.className = `review-card ${isCorrect ? "correct" : "incorrect"}`;

      const heading = document.createElement("h4");
      heading.textContent = `${index + 1}. ${question.prompt}`;

      const yourAnswer = document.createElement("p");
      yourAnswer.className = `your-answer${isCorrect ? "" : " wrong"}`;
      yourAnswer.textContent = `Your answer: ${question.options[selected] ?? "No answer"}`;

      const correctAnswer = document.createElement("p");
      correctAnswer.className = "correct-answer";
      correctAnswer.textContent = `Correct answer: ${question.options[question.answerIndex]}`;

      const source = document.createElement("p");
      source.className = "source-note";
      source.textContent = `From page ${question.sourcePage}: “${question.explanation}”`;

      card.append(heading, yourAnswer, correctAnswer, source);
      return card;
    }),
  );
}

function resetToSetup() {
  state.questions = [];
  state.answers = [];
  state.currentIndex = 0;
  showView("setup");
}

elements.dropZone.addEventListener("click", () => elements.pdfInput.click());
elements.dropZone.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    elements.pdfInput.click();
  }
});
elements.pdfInput.addEventListener("change", () => selectFile(elements.pdfInput.files[0]));

for (const eventName of ["dragenter", "dragover"]) {
  elements.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.dropZone.classList.add("dragging");
  });
}
for (const eventName of ["dragleave", "drop"]) {
  elements.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.dropZone.classList.remove("dragging");
  });
}
elements.dropZone.addEventListener("drop", (event) => {
  selectFile(event.dataTransfer.files[0]);
});

elements.generateButton.addEventListener("click", generateFromPdf);
elements.textButton.addEventListener("click", generateFromText);
elements.sampleButton.addEventListener("click", () => {
  elements.notesText.value = sampleNotes.trim();
  setStatus("Sample data-structures notes loaded. Click “Generate from text.”");
});
elements.nextButton.addEventListener("click", nextQuestion);
elements.quitButton.addEventListener("click", resetToSetup);
elements.newQuizButton.addEventListener("click", resetToSetup);
elements.retakeButton.addEventListener("click", () => {
  state.answers = Array(state.questions.length).fill(null);
  state.currentIndex = 0;
  renderQuestion();
  showView("quiz");
});

document.addEventListener("keydown", (event) => {
  if (elements.quizView.classList.contains("hidden")) return;
  const number = Number(event.key);
  if (number >= 1 && number <= 4) chooseAnswer(number - 1);
  if (event.key === "Enter" && state.answers[state.currentIndex] !== null) nextQuestion();
});

# Kiyoshi Quizes Your Class


TO USE THIS APPLICATION, JUST CLICK THIS LINK:

https://kpandey21.github.io/pdf-lecture-quiz/


An online quiz application that turns lecture-note PDFs into multiple-choice
practice questions.

Drop in a PDF, choose how many questions you want, answer them one at a time,
then view your score and a full review with the source sentence and page number
for every answer.

## Features

- Drag-and-drop PDF upload
- PDF text extraction in the browser with [PDF.js](https://mozilla.github.io/pdf.js/)
- Automatic definition and fill-in-the-blank question generation
- 5, 10, 15, or 20 questions per quiz
- One-question-at-a-time quiz flow with progress bar
- Keyboard answers with keys `1`–`4`
- Final score, percentage, retake option, and answer review
- Paste-notes fallback and built-in sample lecture
- No account, backend, or database required

## Privacy

The PDF is processed locally in the user's browser. It is not uploaded to a
server by this application. The only network requests are for the static site
files and the PDF.js library from a CDN.

## How question generation works

The generator is intentionally extractive rather than generative:

1. PDF.js extracts selectable text page by page.
2. The text is split into usable lecture sentences.
3. Sentences are ranked using definition patterns, repeated key terms,
   capitalized phrases, quoted terms, and sentence quality signals.
4. Definition sentences become questions such as “What is binary search?”
5. Other high-value sentences become fill-in-the-blank questions.
6. Distractors are selected from other definitions and key terms in the same
   lecture, so the wrong answers stay on-topic.
7. Every question stores its source sentence and PDF page for review.

Because answers come directly from the notes, the app does not invent facts.
The trade-off is that it works best with typed notes containing complete
sentences and definitions. Scanned PDFs need OCR before their text can be read.

## Run locally

No build step or package installation is required.

```bash
npm start
```

Then open <http://localhost:8000>.

You can also serve the folder with any static file server. Opening
`index.html` directly as a `file://` page may block JavaScript modules in some
browsers, so a local server is recommended.

## Run tests

The quiz-generation logic is separated from the browser UI in `src/quiz.js`
and tested with Node's built-in test runner:

```bash
npm test
```

## Project structure

```text
.
├── index.html              # Page structure
├── styles.css              # Responsive UI styling
├── src/
│   ├── app.js              # PDF reading, quiz flow, scoring UI, review
│   └── quiz.js             # Pure, testable question-generation logic
├── tests/
│   └── quiz.test.js        # Node test suite
└── .github/workflows/
    └── pages.yml           # GitHub Pages deployment
```

## Deployment

The included GitHub Actions workflow deploys the static site to GitHub Pages
whenever changes are pushed to `main`. If Pages is not enabled automatically,
open the repository's **Settings → Pages** and choose **GitHub Actions** as the
source.

## Future improvements

- OCR support for scanned lecture notes
- Difficulty levels and timed quizzes
- Saved quiz history and weak-topic tracking
- Export questions to flashcards or printable worksheets
- Optional AI-generated conceptual questions with source citations

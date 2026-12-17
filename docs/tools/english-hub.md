# English Learning Hub (`english-hub`)

GCSE English texts, notes and practice in one place. Learners open it from the GCSE Skill Quest
strip (**Learn more** → `/english-hub`). Admins publish articles, section banners and timeline
rows (with images) from `/admin/english-hub`.

## Feature key

`english-hub` — on by default in the server catalogue and client defaults. When
`FEATURES_ENABLED` is a non-empty allowlist, add `english-hub` or the API 404s.

## Client (`client/src/features/english-hub`)

| Route | Page |
|-------|------|
| `/english-hub` | Hub: banner (`/images/english-gcse-banner.png`), category filters, article shelves |
| `/english-hub/:slug` | Redirects to `…/overview` |
| `/english-hub/:slug/:sectionKey` | Article shell: sidebar stays mounted while section data loads; **Overview** (tall CMS banner, tinted glance cards + AO2 quote study list, Plot Summary act rows, Main characters portraits, Key themes image cards, Historical context + FAQ accordion), **Read the full text** (`full-text`), **Act by act** (`act-by-act`), **Characters** (`characters`), **Themes** (`themes`), **Context** (`context`), **Key quotations** (`quotations`), **Essay plans** (`essay-plans`) and **Final Challenge** (`final-quiz`, which replaced Extract walkthrough in #997), below (#926); any other section redirects to Overview (#585) |
| `/admin/english-hub` | Article rail + Overview section tabs; tabbed editor for quote / section banner / section cards with image drops |

Learner hub and article pages clear the fixed navbar with `padding-top: var(--site-nav-height)` so heroes are not tucked under the bar.
The learner article sidebar can collapse to free horizontal space (preference stored in `localStorage`).

Creating an article seeds the standard sidebar (Overview, The Text, Explore, Exam Preparation).
**Overview**, **Read the full text**, **Act by act**, **Characters** and **Themes** are live for learners (#585, #604, #926); Context and the rest say Coming soon. The live list is `LIVE_SECTION_KEYS` in `client/src/features/english-hub/liveSections.ts` (sidebar, phone drawer and router all read it).
Admins upload a cover and Overview cards (JSON create, then the image endpoint — a file on the
create request was returning Unauthorized).

### Read the Full Text (`full-text`, #926)

`/english-hub/:slug/full-text?scene=<sceneKey>` — the text scene by scene, with notes beside it. `?scene=` is optional (first scene) and makes every scene linkable; Previous / Next and Contents only change it.

| Part | What it shows |
|------|---------------|
| Header | Article title on the section banner (else the article cover), section description, **n / total scenes** read |
| Contents | Parts (acts) with read counts, collapsible; scenes with current / read markers |
| Reader | `Act 1, Scene 1` + scene title, `Scene n of total` pager, location, **Read / Understand / Analyse**, text size A− / A+ (kept per device), speeches and stage directions, Previous / Next Scene |
| Notes | Understand: quote, meaning, in simple English, why it matters, related links into other hub sections. Analyse: analysis + why it matters. Read: notes off |
| Scene Recap | What happened, why it matters, one quote to remember, **Check My Understanding** (only when the recap has `checkHref`) |

Lines with a note are highlighted (amber; lavender while open). The layout follows the reader's own width (`@container fulltext`, so a collapsed sidebar counts): three columns from 54rem, Contents + text with notes in a bottom sheet from 40rem, and below that the phone layout — compact title strip, Contents and the article pages in a slide-in drawer (the article sidebar is hidden), notes in a bottom sheet, sticky Previous / Next.

Pressing Next marks the current scene read; signed-in learners' progress is posted to the server, failures are ignored. Until the server serves an article's text the page shows **Coming soon** (any 404 on the contents).

Note links (Related links) to sections that are not live show **Soon** instead of linking, so they never bounce to Overview. `?mode=read|understand|analyse` opens the reader in that mode (Act by Act uses `analyse`).

**Data** comes from the full-text endpoints below. They are the draft contract in #923 (AI import #924, server #925) and are not live yet; the client runs on MSW mocks (`mock/fullTextFixtures.ts`: Macbeth, 5 acts / 28 scenes, Act 1 Scene 1 complete with notes).

### Act by Act (`act-by-act`, #926)

`/english-hub/:slug/act-by-act?act=<actKey>` — one act per page, `?act=` optional (first act).

| Part | What it shows |
|------|---------------|
| Header | `<Title>: The Story Unfolds` on the section banner, section description |
| Act bar | Act tabs (label + short title; current / completed markers), **n / total Acts Completed** |
| Act intro | `Act n of total`, heading, tagline, act picture, *What Happens in Act n?*, *Things to Remember*, **Explore Detailed Act Summary** (scrolls to the scenes) |
| The Story Unfolds | Scene timeline (thumbnail, title, one-line blurb; opened scenes ticked) and the chosen scene: picture, What Happens / Why It Matters, quote + speaker, Key Analysis, Themes, Characters, **Read Original Scene** (`full-text?scene=`) and **Explore Full Analysis** (`…&mode=analyse`). Detail sits beside the list from 52rem, under the chosen scene below that |
| Quotes to Remember | Quote cards (picture, quote, speaker, scene, meaning, useful for, **Explore Analysis**), **Practise These Quotes** (scrolls to the Quick Check), Quote Tip |
| Quick Check | One question at a time with an A–D choice, instant Correct / Not quite with explanation and key takeaway, step dots, then **Act n Complete!** (score, XP from the server, Continue to the next act, Try again) |

Act, scene, quote and character pictures are added by admins; a placeholder stands in until then. A 404 on the act list shows Coming soon; an act without a published quiz just has no Quick Check. Quick checks are 5–7 questions, the article's final quiz 10–15 (#927 / #928). Data is the Act by Act + Quizzes contract in #923, mocked in `mock/actFixtures.ts` (Macbeth Act 1 complete, 5-question check; Acts 2–5 stand-ins).

### Characters (`characters`, #926)

`/english-hub/:slug/characters?character=<key>&tab=<tab>` — one character study at a time; both params are optional (first character, Overview).

| Part | What it shows |
|------|---------------|
| Character row | Every character (picture, name, role; completed ticked) — switches the study |
| Hero | `<ARTICLE> \| Character Study`, name, role in gold, tagline. Analysis and Exam Practice retitle it (*Deeper Analysis*, *Exam Focus & Practice*) |
| Tabs | Overview · Journey · Quotes · Relationships · Analysis · Exam Practice (`?tab=` = `journey`, `quotes`, `relationships`, `analysis`, `exam`) |
| Overview | Who Is …?, … in 5 Words, The Biggest Conflict, Things to Remember (with pictures) |
| Journey | How … Changes: one card per act stage (opens on the middle one), the chosen stage's What Happens / What Does This Reveal / Key Quotation / Why It Matters, The Big Picture chain |
| Quotes | Key quotation cards (scene, meaning, reveals, theme tags, **Explore Analysis** into the full text in Analyse mode) and a link to the Exam Practice check |
| Relationships | Relationship picker with Beginning → Turning Point → Ending and a quote; Key Themes (each links to its theme study) |
| Analysis | Insight cards (Big Idea, Key Evidence, Method, Deeper Meaning) and Build a Stronger Analysis (basic → stronger → why) |
| Exam Practice | GCSE-style question with board and marks, Build a Strong Paragraph, Model Paragraph with grade, Quick Check preview → **Start Quiz** opens the shared Quick Check; finishing shows *Character Study Complete!* and **Next:** the next character |

Simplified from the references on purpose: no quote-matching challenge, character comparison, "Plan My Answer" or video buttons yet — they need content the contract does not have. Characters whose study is not imported show stand-in copy; a 404 on the list shows Coming soon. Data is the Characters contract in #923, mocked in `mock/characterFixtures.ts` (Macbeth complete with a 5-question check; Lady Macbeth, Banquo, Macduff, The Witches as stand-ins).

### Themes (`themes`, #926)

`/english-hub/:slug/themes` lists the themes; `?theme=<key>&tab=<tab>` opens one theme study (an unknown key shows the list).

| Part | What it shows |
|------|---------------|
| Themes list | Hero *Themes in …* with "n / N themes mastered", a card per theme (picture, icon, summary, linked characters, **Explore Theme**; mastered ticked) and *Not Sure Where to Start?* (the contract's `recommended` theme + **View Themes Summary** to Overview) |
| Theme row + hero | All Themes plus every theme (mastered ticked); `<ARTICLE> \| Theme Study`, icon and title. Tracker, Key Evidence and Exam Focus retitle it |
| Tabs | Overview · Theme Tracker · Key Evidence · Exam Focus (`?tab=` = `tracker`, `evidence`, `exam`) |
| Overview | What Is …? with picture, the Big Ideas journey (usually three steps), The Big Question, Quick Links (Key Characters, Related Themes, Context, Key Scenes) |
| Theme Tracker | One column per act: strength bar (1–5), title, what happens, **Read** link into the full text. Not in the references; designed to match |
| Key Evidence | Essential Quotations (stage, quote, scene + speaker, Meaning / Method / Why It Matters, **Explore Analysis**) and Connections (characters, related themes, context, *Need More Evidence?* → Key Quotations) |
| Exam Focus | GCSE question with board, marks, **Read the Extract** and **View Model Answer**; Make It Stronger (basic → stronger → why); Model Paragraph; Key Takeaways; Quick Check preview → **Start Quiz**; finishing shows *… Mastered!*, Themes Progress and **Next Theme** |

Simplified from the references: no "Plan My Answer" or video guide yet (no content for them). Themes whose study is not imported show stand-in copy; a 404 on the list shows Coming soon. Data is the Themes contract in #923, mocked in `mock/themeFixtures.ts` (Ambition complete with a 5-question check; the other seven as stand-ins).

Shared study pieces live in `components/study/` (cards, header/hero/tabs, Make It Stronger, Quick Check preview); the Quick Check itself (`components/quiz/QuickCheck.tsx`) is shared by Act by Act, Characters and Themes and sizes itself from its own width.

### Context (`context`, #926)

`/context?tab=history&topic=witchcraft`. Every page below shares `components/study/PageHeader` (dark hero with a gold accent word, pill tabs that scroll sideways on phones) and sizes itself from its own width (`@container study`).

| Tab | What it shows |
|-----|---------------|
| Explore the Context (default) | One numbered card per topic (picture, icon, summary) with an **In the play:** line that opens the topic in History Meets … |
| History Meets … (`history`) | Topic chips; *The Historical World* beside *Inside <play>* with an arrow between; Key Evidence quote, The Connection, Why It Matters; Key Takeaway banner |
| Context in Your Exam (`exam`) | Make It Stronger (basic → stronger pairs); Context Connection Builder (moment, context, connection → the matching exam-ready point, **Copy**); Key Tips for AO3, Exam Phrase Starters, Try It Yourself (→ Quick Check, Essay plans) |
| Quick Check (`quiz`) | The shared Quick Check for `quizKey` (`context-macbeth`) |

The reference's separate "Overview" tab is folded into Explore the Context, since the article already has an Overview page.

### Key Quotations (`quotations`, #926)

| Tab | What it shows |
|-----|---------------|
| Explore Quotes (default) | Every quote at first (*All N Quotes*); the **Essential N** toggle narrows it to *Start With These N Quotes*; a learned bar for the essentials; search, By Character / By Theme / By Act; one quote open at a time (picture, In Simple English, Why It's Important, Useful For, **Explore Analysis**, **Practise Quote**, **Save**, **Mark as Learned**, Quote Power badge); side Quote Power teaser and Revision Tip |
| Quote Power (`power`, `?quote=`) | Quotes that have lenses on the left; the quote on a scroll, one tab per lens (explanation + How to Use It in an Exam), More Connections |
| Practise Quotes (`practise`, `?set=`) | Finish the Quote · What Does It Show? · Use It in an Exam, each a quiz run in the shared Quick Check |
| My Saved Quotes (`saved`) | Saved / Need Revising / Learned counts, **Revise My Quotes**, All / To Revise / Learned filters, search, sort (last saved, order in play), Revise ⇄ Learned toggle, unsave; Revision Tools (Flashcards, Quick Quiz, Use in an Essay, Explore More) |

Saving and marking learned update the page at once and roll back with a message if the server refuses.

### Essay Plans (`essay-plans`, #926)

`/essay-plans` is the **Essay Studio**: *Not Sure How to Plan an Essay?* (**Start Guided Essay** → `guidedKey`), search, All / Characters / Themes / Writer's Methods, and a card per question. `?essay=ambition&step=…` opens the guided plan: a five-step stepper (done steps ticked) and a **Next:** bar.

| Step (`step=`) | What it shows |
|----------------|---------------|
| Understand the Question (default) | Board + question (**View Extract** → `full-text?scene=`), Break It Down, Choose Your Main Argument (Basic / Developed / Thoughtful, recommended starred, a nudge if a weaker one is picked); Key Takeaway, Top Tips, AO Focus |
| Build Your Argument (`argument`) | Thesis and the three paragraph points with their quotations; Why This Works, Your Introduction. Not in the references; designed to match |
| Build a Paragraph (`paragraph`) | From Idea to Analysis (4 steps), See It in Action (Basic / Better / Stronger with grade and Why It Works), Breakdown; Key Terms, Try It Yourself (point, quotation, a box to write in, **Show Example**) |
| Complete Plan (`plan`) | Question, thesis, Introduction / P1–P3 / Conclusion rows that expand to Point · Evidence · Analysis; At a Glance, Useful Extras (alternative quotations, different argument, model answer, Print / Save as PDF), **Practise This Essay** |
| Practise & Improve (`practise`) | The essay's skills quiz in the shared Quick Check |

### Final Challenge (`final-quiz`, #997)

Replaced **Extract walkthrough** in the sidebar (its learner page and admin upload option are gone; content already stored is kept). The sidebar reads **Final Challenge** with a trophy. `/final-quiz` loads `quizzes/final` (the uploaded Final Quiz document when one is published, with every question in it however many there are; otherwise the AI-written final quiz of 10–15, #1231) and runs it in the shared Quick Check, headed with the quiz's title, scored on the server with XP on the first sitting. With nothing published it shows the not-published panel. New texts are seeded with it; an older text's `extract-walkthrough` sidebar entry is renamed to it the first time the text is opened (`upgradeNav` in `index.ts`).

An uploaded Final Quiz document wins over a generated final quiz, so re-uploading it changes what learners see once the upload is published. The import keeps every question, numbered `q1`, `q2`… as in the document. If two questions share an id, they are numbered afresh in order. An attempt takes up to 500 answers.

### Music Video (`music-video`, #1001)

A sidebar entry under Explore (film icon and a sparkle). The page shows a title, a short intro and the video. The video is either a YouTube or Vimeo link (embedded; the page's CSP already allows both) or an uploaded MP4 / WebM file of up to 100 MB, the host proxy's limit. The admin picks which one learners see.

It is stored on the article as `musicVideo { title, intro, source: link | file, linkUrl, fileUrl }`:
- The title, intro, link and source are saved with `PATCH /api/english-hub/articles/:id`. A link must be `https`.
- The file has its own route, because the shared upload route stops at 10 MB: `POST` / `DELETE /api/english-hub/articles/:id/music-video/file` (`musicVideo.ts`). Removing the file goes back to the link.
- With nothing set, the page shows the not-published panel.

The admin edits it under Study pages → **Music Video** (`MusicVideoAdmin`, with a live preview). New texts are seeded with the entry; an older text gets it the first time it is opened (`upgradeNav`).

### Overview links (#997)

A plot row or theme card with no link of its own opens its page: rows go to `act-by-act?act=<key>`, matched to the published acts by label (`ACT 2` = `Act 2`), then number, then position; a **Coming soon** label becomes **Explore Act 2**. Theme cards go to `themes?theme=<key>`, matched by title (`Supernatural` = `The Supernatural`), or to the themes list. An admin's own link always wins (`hooks/useOverviewLinks.ts`).

These four pages are mocked in `mock/contextFixtures.ts`, `quotationFixtures.ts`, `essayFixtures.ts` and `extractFixtures.ts` (Macbeth only; the Ambition essay and the dagger extract are complete, other essays and extracts list only). Each shows Coming soon on a 404, **except Macbeth** (#959):
- Characters, Themes, Context, Key Quotations, Essay Plans and Extract Walkthrough have no server store yet. A 404 for Macbeth is answered from `content/bundled.ts`, which reuses those same fixtures, so the live pages show their real UI.
- Saved and learned quotes, and quizzes taken on those pages, are kept in the learner's browser (`localStorage` key `englishHub:macbeth:progress`). No XP is awarded, because the server hasn't seen the attempt.
- The server's answer always wins once it exists.
- Act checks and the final quiz are never bundled (#928).

### Admin publish flow (UI)

Landing view is select-and-edit only — no how-to wall and no create form until **New article**.
The left rail lists articles and Overview section tabs (always expanded; main Admin AppShell rail is what collapses).

**Read the Full Text** (last rail entry, #952; `components/admin/FullTextAdmin.tsx`) imports the
article's text through the #925 admin API:
- Upload a PDF / Word / text file, or paste the text. Choose play or novel, and whether the AI writes notes.
- **Check structure** runs the engine's parse only: parts, scenes, lines and skipped front matter, with no AI.
- **Start import** runs the job. A progress bar follows it (polled every 2 s), and a failed import shows its error.
- Review shows draft / published, stats, warnings and the contents. Each scene opens to its lines (noted ones underlined), notes and recap, and its title can be edited.
- **Publish**, **Unpublish**, **Delete** (which also removes learners' reading progress) and **Open learner page**.
- Importing again over a published text asks first, because it goes back to draft.
- Editing individual lines and notes is in the API but not this screen yet.

Editing is **one panel per Overview region**. Use the toolbar **Preview** button to open a modal showing how that section looks on the learner page (no side-by-side preview column).

| Panel | Learner surface |
|-------|-----------------|
| Hero banner | Overview hero (eyebrow, title, description, banner image) |
| Key facts | Dark side box (genre, year, character list, signature quote) |
| About / Theme chips / Exam | Numbered glance cards |
| Revision tip | Orange side box |
| Plot / Characters / Theme cards | Dark section **banner title + text + image**, plus timeline / portrait / theme cards. When CMS has no character or theme rows, admin lists the same baked Overview cards with **Import Overview … to CMS**. Saved rows support **Edit** and **Add/Change image**. |
| Historical context | Cream context card (heading + body + right-hand image), seeded from baked Overview copy; image via `overviewGlance.contextImageUrl` |
| FAQ | Accordion Q&A list (up to 12), seeded from baked Overview FAQs |
| Top quotes | “Top 5 quotes you must know for AO2” (#1132): each quote's theme, words, speaker, act, scene, quick meaning, AO2 analysis, why it matters and **picture** (upload, or a site `/images/...` picture). Up to 8, reorderable. Stored as `overviewGlance.topQuotes`; seeded from the built-in quotes until saved, and a picture no quote uses any more is deleted from uploads. These used to be hard-coded in `overviewContent.ts` with no way to edit them |
| Sidebar quote | Learner left rail |
| YouTube video | Below FAQ: paste a YouTube link, title, description, optional highlight bullets; toggle **Show on Overview** |

Glance fields (`overviewGlance`) and the video block (`overviewVideo`) persist via `PATCH /api/english-hub/articles/:id`.
Baked Macbeth copy in `overviewContent.ts` is the fallback until CMS values are set. The admin editor seeds empty glance fields from that same resolved copy so About / Key facts / etc. match what learners already see.

**Open overview** opens the learner route. Other sidebar keys stay Coming soon.

## Engine — importing a set text (`engine/app/tools/english_hub`, #924)

Turns a play or novel into the full-text shape above, with AI-drafted notes and recaps for an
admin to review. Mounted at `/tools/english-hub` always: it is a **shipped** tool
(`ToolSpec(shipped=True)`), so like the server's shipped pages it does not need to be listed in
`FEATURES_ENABLED`. The engine stores nothing; the server keeps
the draft and the admin's edits (#925).

| Method & path | What |
|---|---|
| `GET /tools/english-hub/info` | Tool key and version |
| `POST /tools/english-hub/parse` | The structure only (parts, scenes, lines): no model calls, for checking the text was read right |
| `POST /tools/english-hub/import` | The full draft. Runs as a job: `202 { jobId }`, progress on `GET /jobs/{id}/events`, the draft on `GET /jobs/{id}` (`result.output`). `?wait=true` runs inline |

Request (`ImportInput`): `{ articleTitle, kind: "play" | "novel", text }` **or**
`{ articleTitle, kind, document: { filename, contentBase64 } }` (PDF, Word or PowerPoint; the
extension picks the reader), plus `withNotes` (default `true`). The job row records the title,
kind and filename, never the document.

Response (`FullTextImport`): `{ articleTitle, kind, status: "draft", parts[], stats: { parts,
scenes, lines, notes, skippedFrontMatter }, warnings[] }`; `parts[].scenes[]` are exactly the
client's `FullTextScene` (`key` `1-1`, `label` `Scene 1`, `title`, `location`, `lines[]`,
`notes[]`, `recap`).

How it works:

- **Parsing is deterministic** (`parse.py`). A play splits on `ACT` / `SCENE` headings (roman,
  arabic or word numbers; `ACT I. SCENE I.` on one line; `PROLOGUE` / `EPILOGUE`). A speech
  starts at a speaker name: `MACBETH.` alone, `MACBETH. So foul…` inline, or `Macbeth: So foul…`.
  Speaker names are title-cased and shown on the first line of a speech, and again after a stage
  direction interrupts it. Stage directions (`[Exeunt.]`, `_Enter…_`, `Enter three Witches.`) are
  their own lines, with the wrapping markup dropped. A novel splits on `CHAPTER` / `STAVE` (and
  `BOOK` / `PART`) and keeps paragraphs, joining hard-wrapped lines. Everything before the first
  heading (title page, cast list) is counted as `skippedFrontMatter`. A "play" with no act or
  scene headings is retried as chapters, with a warning.
- **The model writes only a title, 2–6 notes and a recap per scene** (prompt
  `english-hub.scene-notes@1`, four scenes at a time). It never sees or returns lines to keep.
- **Checks** (dropped and reported as advisory findings, never published): a note on a line that
  is not in the scene, a second note on one line, a note without a meaning; a quote that is not the
  line's own words (replaced by the line); a recap quote not in the scene (replaced by the first
  note's quote). Related links name a kind and the section key is ours (`theme` → `themes`,
  `context` → `context`, `quotation` → `quotations`, `character` → `characters`). The finished
  draft is checked for unchanged lines in order, unique ids and resolvable `noteId`s. Any of those
  failing fails the job.
- **A scene the model fails on keeps its lines** and gets a warning instead of notes.
- Errors: `ENGLISH_HUB_NO_TEXT` (422, no readable text or no recognisable structure),
  `ENGLISH_HUB_UNSUPPORTED_DOCUMENT` (415).

## Engine — quizzes (`engine/app/tools/english_hub/quiz.py`, #927)

AI-written multiple-choice quizzes from the imported text: a **check** on one part (an act),
5-7 questions, and a **final** quiz on the whole text, 10-15 questions. Drafts only: the server
stores them for an admin to review before learners see them (#928).

| Method & path | What |
|---|---|
| `POST /tools/english-hub/quiz` | One quiz, inline. `{ articleTitle, kind: "check" \| "final", unitKey (a check's part key, e.g. "act-1"), count?, parts, avoid? }` → `HubQuiz` |
| `POST /tools/english-hub/quizzes` | A check per part plus the final (`includeFinal`, default `true`), as a job (`202 { jobId }`; `?wait=true` inline) → `{ quizzes: HubQuiz[], warnings }`. A quiz that fails costs a warning, not the set |

`parts` are the stored text's parts and scenes (`lines`, `notes`, `recap`). A check is written from
its act's **full lines**, so it cannot ask about anything later. The final quiz is written from
every scene's **recap and noted lines**, because the whole text is too long for one prompt.

`HubQuiz`: `{ key ("act-1", or "final"), kind, title ("Quick Check: Act 1" / "Final Quiz: Macbeth"),
status: "draft", questions: [{ id "q1"…, tag: Recall | Understanding | Analysis | Context,
prompt, options: [{ id: "a"-"d", label }], answerId, explanation, takeaway?, sceneKey }],
warnings }`. This is the client's `Quiz` shape plus `sceneKey` and `status`.

Checks (failing questions are dropped): exactly four options, all distinct and non-empty, one
correct; `sceneKey` inside the unit; a prompt and an explanation; no near-duplicate or repeated
prompt (`avoid` included); the shared safety filter. Fewer than the minimum left: one top-up call
for the shortfall (told what to avoid), then `422 ENGLISH_HUB_QUIZ_TOO_SHORT`. More than the
maximum: cut to it. Options are shuffled, seeded by quiz and prompt, so the answer is not always
in the model's favourite position and the same draft always comes out the same.

## Plays and novels (#964)

Every story uses the same pages; only the text and pictures change. A story is a **Play** or a
**Novel**, chosen by the admin (*Story type* when the story is created, and in the editing
toolbar). It is saved as `kind` on the article (`'play' | 'novel'`, default `play`).

- **Full text:** the import's Type defaults to the story's kind. A novel is split by whatever headings its document uses (Chapter, Stave, Book / Part); those words are the labels learners see. A novel with no books or parts drops the made-up "Part 1" from the reader's heading.
- **Section import:** the engine is told the kind. For a novel, Act by Act is built from the novel's own divisions, labelled as the document names them (e.g. "Stave 1"), with keys still `act-1`, `act-2`… so the pages and links stay the same.
- **Words on the pages:** `content/wording.ts` (`useTextWords()`, provided by the article page) gives "act / scene / the play / Shakespeare" for a play, and "chapter / the novel / the author's surname" for a novel. Act by Act labels its divisions from the imported label (`unitOf('Stave 1')` → `Stave`). Plays keep exactly the wording they had.
- **Page names:** every imported page's admin panel has a **Sidebar name** (the section's `navLabel`, also the page title), e.g. "Act by act" → "Stave by stave".
- **Unimported pages:** a page with nothing imported and published still shows Coming soon.

## Upload Content with AI (#989; replaces the per-page imports of #961)

The content team keeps one Word document per section (act by act, characters, themes, quotes,
essay studio, final quiz, full reader, overview). The format of those documents is not final, so
nothing depends on their wording or IDs — only on their **headings** and their content.

**Admin** (`pages/AdminEnglishHubPage.tsx`): the article's sidebar has three groups.
- **AI → Upload Content with AI** (`components/admin/AiUploadAdmin.tsx`), the only place a document is uploaded:
  1. Choose the file (Word, PDF, PowerPoint or text), or paste it.
  2. The **Section** dropdown starts on **Let AI decide**. The AI reads the file name, title and headings and says which section it looks like and why; the admin confirms it or picks another.
  3. The AI fills that section as a **draft**, with a progress bar. Long documents take a few minutes.
  4. **Review and publish …** opens that section's own link.
- **Overview page:** Hero banner … YouTube video, edited as before. An *Overview* upload shows its draft as a form on the upload page. **Publish to overview** writes each part into the fields these links edit (`server/src/modules/english-hub/sections/overview.ts`):
  - Only what the document has is written.
  - Band blocks are updated in order and keep their pictures.
  - Blocks the document no longer has are hidden, not deleted.
- **Study pages:** Read the Full Text (`FullTextAdmin`, review and publish as before) and Act by Act, Characters, Themes, Context, Key quotations, Essay plans, Extract walkthrough, Final quiz (`SectionContentAdmin`). Each shows:
  - Status, with **Publish** / **Unpublish** / **Delete** / **Open learner page**.
  - The page's **Sidebar name**.
  - **Edit content**: every field of the page as a form (`ContentEditor`), built from the content itself, so no page needs a form of its own. Lists can be added to, removed from and reordered. Every `imageUrl` is a picture slot (**Add / Change picture**), with the document's picture brief (`imageBrief`) shown as a suggestion.
  - **Save changes** must come before **Publish**.

**Engine** (`engine/app/tools/english_hub`):
- `document.py` reads a Word document with its heading levels (and tables, row by row), and splits it at its headings into pieces of about 12,000 characters. Each piece knows the headings it sits under.
- `section_import.py` (`POST /tools/english-hub/section-import`, a job) reads the pieces four at a time against the page's **template**: the page's own Macbeth content (`client/…/content/templates.ts`), or `OVERVIEW_TEMPLATE` for the Overview. It then merges the answers:
  - List items that are the same thing (same key, title, name or text) become one.
  - Text keeps its fullest version.
  - Repeated question ids are renumbered.
- **Why pieces:** a single call is cut off after 60 seconds, and a job is stopped after 120 seconds without progress. One call writing a whole page from a 200-page document failed on both counts. Now every piece reports progress, a heartbeat runs every 20 seconds, and calls run with thinking off and a JSON reply (`CallOptions.thinking_budget` / `json_reply`).
- **Failures:** a piece that fails is halved and retried. A piece that still fails becomes a warning, never a failed upload.
- **Nothing left out (#1001):**
  - **Thin items are read again.** A study item that comes back with next to nothing (under 300 characters where the template's example is a full study) is read once more, on its own, from the document's own section on it: the biggest heading that names it. A heading naming a longer name that holds it ("Lady Macbeth" when looking for "Macbeth") does not count. This happens at most 12 times per upload. An item that is still empty becomes a warning naming it. Since #1015 an item is also read again when two or more of the template's main parts are empty (Lady Macbeth came through with a journey and an analysis but no overview, role, tagline, quotes or relationships). The second read is told exactly which parts to fill, what already came through is kept, and parts still missing afterwards are named in a warning.
  - **Different keys are never joined on a label.** Two items whose keys differ are only joined on what they are: their name, title, prompt, question or text.
  - **Keys come from the item's own name.** The model is told never to reuse the template item's key or name for another item.
  - **The historical context is kept in full.** The Overview's `context.body` is written in full, as paragraphs. It is joined from every part of the document that has some, not cut to the longest one. It is stored up to 8,000 characters and shown paragraph by paragraph.
- **What's left out:** review flags, developer IDs, source notices and teacher-only notes are left out by instruction. Picture briefs are kept as `imageBrief`.
- `detect.py` (`POST /tools/english-hub/detect`, inline) suggests the section from the file name, title and headings, with keyword matching when the model cannot answer.
- `reader.py`: the full-reader document is not a bare script; each scene has a summary, notes, analysis, a quiz, review flags and then the original text. When a Word document's headings name scenes ("ACT 1 · SCENE 1 — …") or a novel's chapters, the full-text import reads each scene's part with the model:
  - It returns the original text as lines (speaker, kind, words), the document's own notes, and the recap.
  - Every line must be in that part of the document, comparing letters only. A line that isn't is dropped and reported.
  - Notes are re-anchored to the line their quote is really on.
  - A document with scene headings but no original text (the act-by-act document) is refused with a message saying to upload it as Act by Act.
  - A bare script still goes to the parser (`parse.py`).

**Server** (`sections/`): `EnglishHubSectionContent`, one per article per section (`overview` included), `draft` until published.
- `POST …/admin/articles/:articleId/ai-upload/detect` (multipart `file` or `text`) asks the engine which section a document is for.
- `GET …/section-content[/:sectionKey]` polls an upload, and stores a finished one as a draft once.
- `POST …/:sectionKey/import` (multipart `file` or `text`, plus `template`).
- `PATCH …/:sectionKey` `{ published }`. For `overview` this writes the draft into the Overview and returns `applied`, the parts it filled.
- `PATCH …/:sectionKey/data` `{ data }` saves the admin's edits. The English Hub admin routes accept JSON bodies up to 4 MB.
- `PATCH …/:sectionKey/image`, and `DELETE`.
- **Learner pages:** published content is served on the pages' existing endpoints. An imported Act by Act wins over the acts built from the full text. An imported Final Quiz serves `quizzes/final` when no AI-written one is published. A page with nothing published is a 404, so Macbeth keeps its built-in content (#959).

## HTTP contract (`server/src/modules/english-hub`)

Images are stored with the shared uploader: `POST /api/upload?folder=english-hub` writes
`server/uploads/english-hub/<file>` and the hub then records `/api/uploads/english-hub/<file>`.

### Learner

| Method & path | Notes |
|---------------|--------|
| `GET /api/english-hub/categories` | Fixed shelves |
| `GET /api/english-hub/articles?category=&published=` | Default published only; `published=all` needs admin cookie |
| `GET /api/english-hub/articles/:slug` | `{ article, nav }` |
| `GET /api/english-hub/articles/:slug/sections/:sectionKey` | `{ article, nav, section, blocks }` |

### Learner — full text (#925)

| Method & path | Notes |
|---------------|--------|
| `GET /api/english-hub/articles/:slug/full-text` | `{ parts: [{ key, label, scenes: [{ key, label, title }] }], progress: { readSceneKeys } \| null }` (`null` signed out, read from `student_token` when present). `404 ENGLISH_HUB_FULL_TEXT_NOT_FOUND` until the article is published **and** its text is published |
| `GET /api/english-hub/articles/:slug/full-text/scenes/:sceneKey` | `{ scene, prevSceneKey, nextSceneKey, index, total }`; `scene` = `{ key, label, title, location, lines[], notes[], recap }` |
| `POST /api/english-hub/articles/:slug/full-text/progress` | `{ sceneKey }` → `{ readSceneKeys }` (signed-in learner) |

`lines[]`: `{ id, kind: speech \| direction \| paragraph, speaker?, text, noteId? }` — `speaker` on the first line of a speech only. `notes[]`: `{ id, quote, meaning, simpleEnglish, whyItMatters, analysis?, related: [{ kind: theme \| context \| quotation \| character, label, sectionKey }] }`. `recap`: `{ whatHappened, whyItMatters, quote, checkHref? }` or `null`. Types: `client/src/features/english-hub/types.ts` (client) and `EnglishHubFullText*` in
`server/src/types/index.ts` (server).

Storage (`server/src/modules/english-hub/fullText/`): `EnglishHubFullText` (one per article: the
contents, `draft` / `published`, the last import's state), `EnglishHubScene` (one per scene, with
`order` across the whole text for prev / next and "n of total"), `EnglishHubReadProgress` (one per
learner per article). A text is served to learners only once an admin publishes it. Storing a new
import always sets it back to `draft`.

### Admin — full text (#925, `admin_token`)

| Method & path | Notes |
|---------------|--------|
| `GET /api/english-hub/admin/articles/:articleId/full-text` | `{ status, kind, parts, stats, warnings, publishedAt, import: { status: idle \| running \| succeeded \| failed, jobId, percent, stage, error, source } }` |
| `PATCH …/full-text` | `{ published }`. Refused while an import runs or before there is any text |
| `DELETE …/full-text` | Removes the text, its scenes and learners' reading progress |
| `POST …/full-text/preview` | Multipart `file` **or** `text`, plus `kind`. The engine's structure-only parse (no model, nothing stored) |
| `POST …/full-text/import` | Multipart `file` (PDF / Word / PowerPoint / text, 20 MB) **or** `text`, plus `kind` and `withNotes`. Starts the engine job (#924): `202 { jobId }`. `409` while one is running |
| `GET …/full-text/import` | Polls the job. The first poll that sees it finished stores the draft (once). Answers like `GET …/full-text` |
| `GET …/full-text/scenes/:sceneKey` | One scene with prev / next, drafts included |
| `PATCH …/scenes/:sceneKey` | `{ title?, location?, recap? }` (`recap: null` removes it) |
| `PATCH …/scenes/:sceneKey/lines/:lineId` | `{ text?, speaker?, kind? }` |
| `PUT …/scenes/:sceneKey/notes/:noteId` | A note plus its `lineId`. `noteId` `new` adds one (`201`, `n<next>`). Moving it to a line that already has a different note is `409` |
| `DELETE …/scenes/:sceneKey/notes/:noteId` | Removes the note and unlinks its line |

### Learner — Act by Act and quizzes (#928)

| Method & path | Notes |
|---------------|--------|
| `GET /api/english-hub/articles/:slug/acts` | `{ acts: [{ key, label, title }], progress: { completedActKeys } \| null }`. 404 until the full text is published |
| `GET /api/english-hub/articles/:slug/acts/:actKey` | `{ act }`: heading, tagline, imageUrl, summary, keyPoints[], scenes[], quotes[], quoteTip, quizKey |
| `GET /api/english-hub/articles/:slug/quizzes/:quizKey` | `{ quiz: { key, kind: check \| final, title, questions: [{ id, tag, prompt, options[], answerId, explanation, takeaway? }] } }` |
| `POST /api/english-hub/articles/:slug/quizzes/:quizKey/attempts` | `{ answers: [{ questionId, optionId }] }` → `{ correct, total, xpAwarded, completedKeys }` (completed acts for an act check, characters for a character check, themes for a theme check); server re-grades, XP once |

**Act by Act is built from the published full text** (`quizzes/service.ts`, no store of its own),
so it works as soon as a text is published and follows every edit to it:
- An act is a part of the text. Its title is its first scene's title.
- `summary` is each scene recap's first sentence, and `keyPoints` are the first four scene recaps.
- `scenes[]` is each scene's recap: the blurb, what happens and why it matters, the recap quote with its speaker, the first note's analysis, theme labels from the notes, and the speakers as characters.
- `quotes[]` are the act's noted lines (up to six).
- `quizKey` is the act key once that act's quiz is published, and `null` before.
- Learner scene recaps get `checkHref` → `/english-hub/:slug/act-by-act?act=<part>`, so **Check My Understanding** opens the act and its quick check.

Quizzes (`quizzes/model.ts`):
- **`EnglishHubQuiz`:** one per article per key (`act-1`…, `final`), `draft` until published. A learner `GET` for anything unpublished is `404 ENGLISH_HUB_QUIZ_NOT_FOUND`, so the page hides its quiz step.
- **`EnglishHubQuizAttempt`:** every sitting, graded on the server. XP is `10 × correct` (`XP_PER_CORRECT`) on a learner's first sitting of a quiz and `0` after, and it's recorded as `english-hub.quiz` learning activity. `completedKeys` are the quiz keys of that kind the learner has sat.
- **`EnglishHubQuizGeneration`:** one per article, the state of the engine job writing its quizzes.

### Admin — quizzes (#928, `admin_token`)

| Method & path | Notes |
|---------------|--------|
| `POST /api/english-hub/admin/articles/:articleId/quizzes/generate` | `{ includeFinal? }`. Sends the stored text to the engine (`/tools/english-hub/quizzes`, #927). `202 { jobId }`. `400` before a text is imported, `409` while one runs |
| `GET …/quizzes` | `{ generation: { status, percent, stage, error, warnings }, quizzes: [{ key, kind, title, status, questionCount }] }`. Polls the job, and the first poll that sees it finished stores every quiz as a **draft** (once) |
| `GET …/quizzes/:quizKey` | The quiz with answers and each question's `sceneKey` |
| `PATCH …/quizzes/:quizKey` | `{ published?, title?, order? }`. `order` lists every question id once. An empty quiz can't be published |
| `DELETE …/quizzes/:quizKey` | Removes the quiz and its attempts |
| `PUT …/quizzes/:quizKey/questions/:questionId` | `{ tag, prompt, options, answerId, explanation, takeaway? }`. `answerId` must be an option, and options must differ |
| `DELETE …/quizzes/:quizKey/questions/:questionId` | |

Deleting an article removes its full text, quizzes, attempts and reading progress too.

In the admin, **Read the Full Text** has a **Quizzes** card under the review:
- **Write quizzes with AI** runs the engine job and shows a progress bar.
- Each quiz shows its status and question count, opens to its questions with the correct answer marked, and can be published, unpublished or deleted.
- Writing them again replaces the quizzes and takes them back to draft, so it asks first.

Read the Full Text and Act by Act show **"… has not been published here yet"** (`NotPublishedPanel`) on a 404, not the Coming Soon banner: those pages have a backend, and they're only waiting for an admin to publish.

### Learner — Characters (draft, #923 / #925)

| Method & path | Notes |
|---------------|--------|
| `GET /api/english-hub/articles/:slug/characters` | `{ characters: [{ key, name, role, imageUrl }], progress: { completedCharacterKeys } \| null }`; 404 until published |
| `GET /api/english-hub/articles/:slug/characters/:characterKey` | `{ character }`: summary fields + tagline, overview, journey, quotes[], relationships[], themes[], analysis, exam (with `quizKey`) |

### Learner — Themes (draft, #923 / #925)

| Method & path | Notes |
|---------------|--------|
| `GET /api/english-hub/articles/:slug/themes` | `{ themes: [{ key, title, summary, icon, imageUrl, characters[] }], recommended: { themeKey, reason } \| null, progress: { completedThemeKeys } \| null }`; 404 until published |
| `GET /api/english-hub/articles/:slug/themes/:themeKey` | `{ theme }`: summary fields + tagline, overview (whatIs, imageUrl, bigIdeas[], bigQuestion), tracker (intro, stages[] with `level` 1–5), evidence (quotes[], characters[], charactersNote, relatedThemes[], context), keyScenes[], exam (board, question, marks, extractSceneKey, stronger, modelParagraph, takeaways[], `quizKey` e.g. `theme-ambition`) |

### Learner — Context, Key Quotations, Essay Plans, Extract Walkthrough (draft, #923)

All 404 until the article's content for that page is published; shapes in `client/src/features/english-hub/types.ts`.

| Method & path | Notes |
|---------------|--------|
| `GET /api/english-hub/articles/:slug/context` | `{ context: { intro, topics[], exam: { stronger[], builder: { moments[], contexts[], links[], points[] }, tips[], starters[], practiceQuestion }, quizKey }, progress: { completedKeys } }` |
| `GET /api/english-hub/articles/:slug/quotations` | `{ quotations: [{ key, text, speaker, characterKey, act, scene, ref, imageUrl, essential, simple, why, usefulFor[], themeKeys[], lenses[], connections[] }], filters: { characters[], themes[] }, practice: [{ key, title, description, icon, quizKey }], tip, progress: { savedKeys, learnedKeys } }` |
| `PUT /api/english-hub/articles/:slug/quotations/:quoteKey/progress` | `{ saved?, learned? }` → `{ savedKeys, learnedKeys }` (signed-in learner) |
| `GET /api/english-hub/articles/:slug/essay-plans` | `{ essays: [{ key, title, question, imageUrl, category: characters \| themes \| methods, tags[] }], guidedKey, progress: { completedKeys } }` |
| `GET /api/english-hub/articles/:slug/essay-plans/:essayKey` | `{ essay }`: board, question, extractSceneKey, understand, thesis, introduction, paragraphs[], conclusion, paragraph (steps, versions, breakdown, keyTerms, tryIt), glance, extras, `quizKey` (e.g. `essay-ambition`) |
| `GET /api/english-hub/articles/:slug/extracts` | `{ extracts: [{ key, title, ref, question, imageUrl, focus[] }], progress: { completedKeys } }` |
| `GET /api/english-hub/articles/:slug/extracts/:extractKey` | `{ extract }`: ref, question, setting, sceneKey, lines[{ speaker, text }], annotations[{ id, phrase, kind, label, note }], walkthrough[], wholePlay[], modelParagraph, `quizKey` (e.g. `extract-dagger`) |

Quiz attempts reuse `POST …/quizzes/:quizKey/attempts`: `context-*`, `essay-*` and `extract-*` checks complete their unit once (XP once); `quotes-*` practice sets can be repeated and complete nothing.

### Admin

| Method & path | Notes |
|---------------|--------|
| `POST /api/english-hub/articles` | JSON (optional `imageUrl` from `/api/upload`); seeds nav sections |
| `PATCH /api/english-hub/articles/:id` | Metadata, quote fields, cover/quote image URLs |
| `POST /api/english-hub/articles/:id/image` | Cover |
| `POST /api/english-hub/articles/:id/quote-image` | Sidebar quote card art |
| `DELETE /api/english-hub/articles/:id` | Cascades sections/blocks + files |
| `GET /api/english-hub/admin/articles/:articleId/sections` | All sections |
| `POST /api/english-hub/admin/articles/:articleId/sections` | Optional banner `file` |
| `PATCH /api/english-hub/admin/sections/:id` | Banner copy fields |
| `POST /api/english-hub/admin/sections/:id/banner` | Section hero image |
| `DELETE /api/english-hub/admin/sections/:id` | Cascades blocks |
| `GET/POST /api/english-hub/admin/sections/:sectionId/blocks` | Overview rows; client POSTs JSON then the image |
| `PATCH/DELETE /api/english-hub/admin/blocks/:id` | |
| `POST /api/english-hub/admin/blocks/:id/image` | Row thumbnail |

```json
{
  "article": {
    "id": "66f…",
    "title": "Macbeth",
    "slug": "macbeth",
    "quoteText": "Fair is foul, and foul is fair.",
    "quoteAttribution": "Macbeth",
    "quoteImageUrl": "/api/uploads/english-hub/…png"
  },
  "nav": [{ "key": "overview", "navGroup": "overview", "navLabel": "Overview", "icon": "overview" }],
  "section": {
    "key": "overview",
    "pageEyebrow": "OVERVIEW",
    "pageTitle": "Plot Summary",
    "pageDescription": "…",
    "bannerImageUrl": "/api/uploads/english-hub/…png"
  },
  "blocks": [{
    "marker": "1",
    "markerTone": "violet",
    "eyebrow": "ACT 1",
    "title": "The Prophecy",
    "description": "…",
    "imageUrl": "/api/uploads/english-hub/…png",
    "primaryLabel": "Study Act 1 →",
    "secondaryLabel": "Read more →"
  }]
}
```

`progressPct` on hub cards is the signed-in learner's share of the text's units done (#997, `progress.ts`): each scene of the published full text (read) and each published quiz, act checks and the final quiz (sat). It is `0` when signed out or when nothing is published.

## Essay Studio: chips and the Essay Skills Quiz (#1031)

**Category chips:** the chips show only the categories the essay plans use. A *Writer's Methods* chip that no plan used left the page blank. *Relationships* now gets a chip of its own.

**The Essay Skills Quiz:**
- It sits between the guided start and the list.
- It has up to 10 questions written in the page from the plans themselves: no model, nothing to upload, and the same plans always give the same quiz.
- The questions ask for:
  - the thesis that answers a question
  - the quotation that supports a point
  - the top-grade version of a paragraph
  - the plan's recommended argument
- Wrong answers come from the other plans.
- It runs in the shared Quick Check as a practice round: marked in the page, with no XP (`components/essays/essayQuiz.ts`).

## Import accuracy and study tabs (#1134)

- **Acts and scenes** (`engine/.../parse.py`): one act per act number, so a repeated `ACT 1` heading continues Act 1. The scene is read after separators (`ACT 1 · SCENE 2 — Title`). An act with no SCENE headings (An Inspector Calls) is read as Part 1, 2… within the act. A contents page is not an act, and a prologue goes to the act it opens. Re-import a text's full text to fix it.
- **Notes:** 4–8 per scene. Every note has meaning, simple English, analysis (method and effect) and why it matters, quoting a complete phrase. The document reader writes missing notes or fields as a GCSE teacher but never changes the text.
- **Read / Understand / Analyse:** Understand shows each note's plain English under its line; Analyse shows the analysis, in violet.
- **Quote practice and context Quick Check:** when no stored quiz exists, the server builds them from the published Key Quotations and Context content (`quizzes/derived.ts`), with no model. A quiz that cannot load says so instead of showing “Loading” forever.
- **Section import:** an item missing a whole study part (a theme's exam focus) is re-read, and the model may write teacher guidance the document lacks, but never quotations or events. **A new import keeps every uploaded picture** (`sections/pictures.ts`); it used to replace the section's data, pictures included.

## Templates, shared pictures and safe re-uploads (#1186)

- **Page templates:** Upload Content with AI has **Download <page> template** for the chosen section. It is a real Word document (`content/docTemplate.ts`, no library) built from the page's own `TEMPLATES` shape: one Word heading per part, a Macbeth example under each, and "copy this block" for lists. Fields the site fills itself (keys, pictures, quiz keys) are left out. The Read the Full Text template shows the act and scene heading format the parser reads. The engine's reader parses the file's headings (checked against `read_blocks`).
- **One picture, every page:** learner pages (`learnerContent`) and the Overview's blocks fill any empty `imageUrl` from the published Characters and Themes pictures, matched by `characterKey`, name, speaker, `themeKey`/`themeKeys` or title (`sections/pictures.ts`). A picture set on the page itself always wins, so a character uploaded once shows on Key Quotations, Act by Act and the Overview too.
- **Re-uploads:** a finished import keeps every picture (#1135). Publishing now stores `liveData`, and learners keep getting that published version while a re-upload waits as a draft, instead of the page disappearing. Editing a published page's content, or setting a picture, updates the live version at once. The admin view returns `liveOnSite`, and while a re-upload is a draft over a live version the section page says *New draft — learners still see the last published version* and the button reads **Publish to replace it**. Otherwise a new Final Challenge document looks uploaded while learners still get the old questions.

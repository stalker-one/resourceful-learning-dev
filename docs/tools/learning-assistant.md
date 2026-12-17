# Ask Riley, the RL Learning Assistant (`learning-assistant`, #1254)

**Riley** is a friendly floating learning buddy in the bottom-right corner. Riley helps anyone find topics, resources, tools and help across Resourceful Learning, whatever their year group. Riley explains ideas, gives hints and chats, but does not just hand over homework answers: for a homework question Riley shows *how* to work it out.

## Riley's two styles

The learner's year (profile `yearGroupName` or `gradeName`) picks the style:

| Style | Who | Look | Voice |
|-------|-----|------|-------|
| `young` | Reception–Year 6 (KS1/KS2, ages 5–11) | bright sky-blue header | the **Primary Learning Companion** persona (`PERSONA_YOUNG`): warm, patient, playful; very simple for KS1, a little more grown-up for KS2 |
| `older` | Year 7 and up (KS3/KS4, ages 11–16) | deep indigo/violet header | the **KS3/KS4** persona (`PERSONA_OLDER`): witty classmate, excellent teacher, supportive coach; never cringe |

A visitor with no account, and a student with no year, gets the `older` look and the student voice.

A signed-in account picks the voice (`audienceOf` on the client, the same split in `chat.ts` and `prompts.py`):

| Account | Voice |
|---------|--------|
| Student, or nobody signed in | `young` or `older`, from their year |
| Parent | talks to the adult about their child |
| Teacher | talks to a colleague about their class |
| School admin or platform admin | talks to a school leader about their school |

- The opening hello is picked at random from several per voice (`components/riley.ts`). It changes every time the panel opens, until the chat starts.
- Under the hello are **three starters**, shown only before the chat begins:
  - young: Find a Topic, Play a Game, Get Help;
  - older: Find a Topic, Exam Help, Study Plan;
  - parent, teacher and school: Find a topic, Past papers, Get help, worded for that account.
- Once the learner sends a message, the chat takes priority. Riley's suggestions appear as taps under the latest reply only.
- Intros and the connection error also differ by style.

## Client (`client/src/features/learning-assistant`)

- `LearningAssistant` is mounted once in `App.tsx` (`SiteAssistant`).
  - `App.tsx` passes it the tools that are switched on, built from the Tools & Games catalogue.
  - It is hidden on `/admin`, the sign-in pages, `/game`, `/dev`, and the quiz and Test Me runners.
- **Badge:** `public/images/assistant/badge.webp`, the "Ask Riley" badge from `public/Ask Riley-floating-icon.png`. It bobs and gives a small wave every few seconds.
  - Riley can be minimised to the badge but never dismissed.
  - All motion stops under `prefers-reduced-motion`.
  - It sits above a page's own fixed bottom bar. A page with one sets `--rl-bottom-bar` on `<html>` to the bar's height; LessonStudio does this for its phone tabs (#1256).
- **Panel:**
  - a slim header with the mascot (`mascot.webp`), the RL logo (`logo.webp`) and "Ask Riley ✨", with Minimise and Make bigger buttons;
  - Riley's own avatar beside each reply (`face.webp`, cropped from `public/rl-chat-bot.png`);
  - the chat and result cards;
  - the input bar.
- **Opening and closing:** Escape minimises the panel. On phones it opens as a sheet from the bottom and steps aside when a card is opened.
- **Kept between pages** in `sessionStorage`:
  - the chat (`rl-assistant:chat`);
  - open or minimised (`rl-assistant:open`);
  - bigger or smaller (`rl-assistant:big`).

  Minimising never resets the conversation.
- **Games:** `App.tsx` tags every Play tool as a `Game`, so "spelling bee game" finds BuzzOff rather than a spelling topic.
- **Cards:** each card links to its page and shows a poster:
  - a topic's overview image or, failing that, its YouTube video's poster;
  - a pack's cover, an English Hub text's image, or a tool's own art;
  - otherwise a coloured tile with an icon.

  A Skill Quest topic also has **Video / Slides / Practice / Quiz** links, which open `/skill-quest/topic/:id?section=…`; the topic page reads `section`. A topic in another year shows a **Riley's Tip** saying so, positively.
- **Homework questions:** a "How to find the answer" box with 2–3 numbered steps, and a Riley's Tip.
- **Open questions** ("what should I do?"): Riley's menu again, under the reply.
- **Request this topic:** shown when nothing was found, or when the exact topic is not on RL and only close alternatives are shown. The request is sent to `POST /api/assistant/requests`.
- **Admin:** `/admin/assistant-requests` (**Topic requests**) lists the requests, with **Mark done**.

## Server (`server/src/modules/learning-assistant`)

| Method | Path | Who | What |
|--------|------|-----|------|
| POST | `/api/assistant/chat` | anyone (30 a minute per address) | `{ message, category, history, yearGroup?, style?, tools }` → `{ reply, cards, followUp, offerRequest, suggestions, steps, tip, showMenu, source }` |
| POST | `/api/assistant/requests` | anyone (5 per 10 minutes) | `{ text, query, yearGroup, page }` → stored in `assistant_topic_requests` |
| GET | `/api/admin/assistant/requests` | admin | the requests, open first |
| PATCH | `/api/admin/assistant/requests/:id` | admin | `{ status: new \| done }` |

**Who is asking** (`visitor.ts`): nobody has to sign in. A signed-in visitor is recognised from the unified session (`rl_access`) or, when that 15-minute cookie has lapsed, from the learner pages' `student_token`. Their id and role go to the engine (so a teacher or parent is answered as one, and the cost ledger is per account) and onto a topic request.

**Cost control:**
- **Daily allowance**: 150 model replies per account a day and 40 per network address with nobody signed in (UTC days, counted in Redis). Past it, the assistant answers from search: it still finds things, only the wording is plainer.
- **Reply cache**: a first message ("past papers", "fractions") is asked by many people in the same words. Its model answer is kept for 10 minutes and reused, keyed by the message, tab, year, Riley's style, role and switched-on tools. A message that follows a conversation is never cached. A cached answer does not use the allowance.

**What it can find** (`catalogue.ts`; the index is rebuilt at most every 5 minutes):
- every Skill Quest topic in every year, with the parts it really has;
- public study packs;
- past papers, grouped by stage, subject and board;
- published English Hub texts;
- the help pages in `help.ts` (real routes only);
- the tools the client sends. A tool whose path is not on this site is dropped (never linked), not refused, so one odd card cannot break the chat. A route pattern such as `/lesson-studio/*` opens the tool itself (`/lesson-studio`).

**Search** (`search.ts`) is forgiving:
- spelling mistakes (edit distance) and part-words;
- other names for a subject (maths, math, mathematics);
- the small words around a topic ("I'm in Year 8 learning about…");
- a word the site has never heard of ("revise for my biology *test*") does not hide the ones it knows, as long as at least half the message is familiar. One familiar word in an unfamiliar request ("particle physics for maths") is not a match.

The learner's own year is ranked first, but every year is searched.

**Reply** (`chat.ts`):
1. The engine (`POST /tools/learning-assistant/reply`) writes a short, friendly reply from a fixed system prompt. It chooses from up to 12 candidates, by id only.
2. When none fit, it may suggest better words ("how plants make food" becomes "photosynthesis"), and the site searches once more.
3. Cards are always built from the index, so a link is never invented.
4. "Try asking…" chips from the model are kept only if searching for them finds something, so a chip never leads to "I couldn't find that". A chip whose best match is a card already in the answer is dropped too.

Names from the Content Manager are tidied when the index is built (stray and doubled spaces removed), so "A Levels " never shows as "A Levels  Maths". The English Hub always includes Macbeth (`/english-hub/macbeth`) and the hub itself, even before a published article row exists; a published article with the same id replaces that standing card. If the person named that page ("macbeth") and the model says it is missing, or names a subject RL does not teach (computing, computer science, ICT), the reply is replaced with a short line and the real card is kept. A first message's cached reply uses key version `v3`, so answers from an older prompt are not reused.

`style` comes from the client. If it is missing, the server works it out from the year (`styleOf`).

If there is no engine, or it fails, the best results are answered from short, varied lines in Riley's voice for that account.

## Engine (`engine/app/tools/learning_assistant`)

- `POST /reply`: one fast structured call, with no thinking.
- Picks that are not candidates are dropped. Links and markdown are stripped from the reply.
- Each candidate in another year carries a `yearFit` worked out in code ("an earlier year: a recap" or "a later year: a look ahead"), because the model alone called an earlier year's topic "ahead".
- `searchTerms` are only allowed on round 1 and with no picks. `offerRequest` may come with picks: "not on RL yet, but this is close". `showMenu` is only allowed when nothing was picked.
- `steps` are capped at 3.
- Temperature 0.2, so the same clear request gets the same picks each time. Riley's variety comes from the prompt ("vary how you start"), the client's opening lines and the server's fallback lines.
- The system prompt (`prompts.py`, `learning-assistant.reply@6`) is `system_prompt(style, role)`:
  - a student's persona for the age band (`PERSONA_YOUNG` or `PERSONA_OLDER`, from the product team's briefs), or `PERSONA_PARENT`, `PERSONA_TEACHER` or `PERSONA_SCHOOL` when that account is signed in;
  - then `RULES`, which every reply follows: British English, short, only real RL content, no subject the candidates do not name (computing is not on RL), hints and steps rather than homework answers, casual chat allowed, never commenting on spelling, open about being an AI.
- A sentence that names computing, computer science or ICT is dropped unless a candidate already says so.
- A candidate fits only when it is about the thing asked for. For "how plants make food", Riley searches again for photosynthesis rather than picking a topic that merely shares a word.
- With nothing found, the prompt names no other content and asks which subject it is for.
- When someone is worried or upset, Riley offers kindness and a trusted adult, not revision.

## Flag

`learning-assistant` is on by default and is in `SHIPPED_PAGE_FLAGS` on the server. The engine tool is `shipped`, so it mounts whatever `FEATURES_ENABLED` says.

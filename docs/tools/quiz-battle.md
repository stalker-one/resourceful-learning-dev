# Quiz Battle

*RL's Kahoot-style live game.* Feature key: `quiz-battle`. Phase 4 (Sprint 7).

## Flow
Host (teacher, parent, student, school admin) selects a question set (topic → engine-generated validated set, an existing Skill Quest quiz, or a saved set) → room created with a **6-character code + QR** → players join on their devices (name + avatar; signed-in or guest) → host starts → timed questions (10–30 s) with points for correctness and speed → live leaderboard between questions → podium at the end → results saved for signed-in players (`learningProfile.recordAttempt`).

## Architecture
- Real-time via **Socket.IO** on the server (`/battle` namespace; Redis adapter for multi-instance). Authoritative game state on the server (`quiz_battle_rooms`, in Redis with persistence of results to Mongo).
- Events: `room:create/join/leave`, `game:start/question/answer/reveal/leaderboard/end`; reconnection with room token; host controls (pause, skip, kick).
- Question sets use the shared question contract; the engine endpoint `POST /tools/quiz-battle/set` generates N validated questions with 4 options and distractor quality checks.
- Foundation for later modes: Beat Your Parent (adaptive difficulty per player), Team vs Team, TV mode (big-screen view + phone controllers).

## Acceptance
20 concurrent players in a room with < 300 ms event latency on the VPS; reconnection within 30 s keeps score; rooms expire; guests cannot access other features; results feed the learning profile for signed-in players.

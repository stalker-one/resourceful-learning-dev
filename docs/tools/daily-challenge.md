# Daily Challenge

*One reason to open Resourceful Learning every day.* Feature key: `daily-challenge`. Phase 2 (Sprint 5).

## Flow
Every user sees the same challenge for their **age band** (KS1–2 / KS3 / KS4 / KS5) each day: a puzzle, question or riddle. One attempt, instant feedback + explanation, score, streak (daily), XP, and a daily leaderboard (year group / friends / school). Home card shows "Today's challenge · 1 attempt · 🔥 streak".

## Content
Engine job at 00:05 UK time generates and validates the next day's challenge per band (`daily_challenges`: date, band, question contract, explanation, difficulty), with a 7-day buffer and manual override by platform admins. Validation as per the pipeline; a second model pass checks that the challenge is solvable and unambiguous.

## Server
`GET /api/daily-challenge/today`, `POST /api/daily-challenge/today/attempt` (one per user per day; server-side marking), `GET /api/daily-challenge/leaderboard?scope=year|school|friends`, `GET /api/daily-challenge/history`. Streak logic in the learning profile (shared with Skill Quest streaks).

## Acceptance
Challenge available for every band every day (buffer alerts if < 3 days ahead); single-attempt enforced server-side; leaderboard scoped by school/year; XP/streak consistent with the rest of the platform.

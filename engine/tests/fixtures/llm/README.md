# Recorded LLM answers

Each file is one scripted answer for `FakeProvider.queue_fixture("<name>")`:

| `kind`  | fields                                              |
|---------|-----------------------------------------------------|
| `json`  | `value` (object or JSON string), `model`, `usage`, `latency_ms` |
| `text`  | `text`, `model`, `usage`, `latency_ms`              |
| `embed` | `vectors` (list of float lists)                     |
| `error` | `code` (`LLM_UNAVAILABLE`, `LLM_TIMEOUT`, `LLM_BLOCKED`), `message`, `details` |

Record a new one from a real call with the `live` test in `tests/test_llm_live.py` (it prints the
answer as a fixture) and commit it next to the tool that uses it. Never include prompt text or
learner data — only the model's answer.

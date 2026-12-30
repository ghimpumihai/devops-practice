# DevOps Practice

A quiz for the DevOps: Cloud Automation course. It runs on your own computer.

- 218 questions, multiple choice and open
- Themes: Docker, Kubernetes, Helm, Cloud & IaC, Observability, CI/CD
- Each question comes up once per quiz; the ones you miss are saved so you can repeat them later
- XP, levels, daily streaks and badges, saved in your browser
- Optional: an AI checks your open answers point by point and tells you what to study

## Without AI

Download the files and double-click `index.html`. There is nothing to install.

## With AI

1. Install [Node.js](https://nodejs.org) 18 or newer.
2. Set up **one** AI from the list below.
3. Open a terminal in this folder and run the start command for that AI.

The quiz opens at http://localhost:8137. Keep the terminal open while you use it, and press Ctrl+C to stop.

| AI | Needs | Start command |
|---|---|---|
| Claude | Claude Code and a Claude login | `node server.js claude` |
| ChatGPT | Codex CLI and a ChatGPT login | `node server.js chatgpt` |
| Gemini | An API key | `node server.js gemini` |
| Groq | An API key | `node server.js groq` |

On Windows you can double-click `start.bat` to start with Claude. For another AI, run `.\start.bat groq` in a terminal.

### Claude

No API key needed. Grading uses Haiku on low effort and counts toward your Claude plan's limits.

1. Install Claude Code: [setup guide](https://code.claude.com/docs/en/setup)
2. Run `claude` once and sign in.
3. Run `node server.js claude`

### ChatGPT

No API key needed. Grading counts toward your ChatGPT plan's limits.

1. Install Codex CLI: `npm install -g @openai/codex` ([other ways](https://learn.chatgpt.com/docs/codex/cli))
2. Run `codex login` and choose to sign in with ChatGPT.
3. Run `node server.js chatgpt`

If you see `deactivated_workspace`, Codex is signed in to a ChatGPT workspace that is no longer active. Run `codex logout`, then `codex login`, and pick another account or workspace.

### Gemini

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Set the key in the terminal, then start the quiz in the same terminal:

   ```powershell
   # Windows PowerShell
   $env:GEMINI_API_KEY = "your-key"
   node server.js gemini
   ```

   ```bash
   # macOS or Linux
   export GEMINI_API_KEY="your-key"
   node server.js gemini
   ```

### Groq

1. Create a key in the [Groq console](https://console.groq.com/keys).
2. Set the key in the terminal, then start the quiz in the same terminal:

   ```powershell
   # Windows PowerShell
   $env:GROQ_API_KEY = "your-key"
   node server.js groq
   ```

   ```bash
   # macOS or Linux
   export GROQ_API_KEY="your-key"
   node server.js groq
   ```

### Good to know

- **Keep keys private.** Set them only in the terminal. Never write a key in these files or commit it.
- **What is sent:** your answer and the question go to the AI you chose. "What to study" sends the questions you got wrong.
- **The AI can be wrong.** You always see the model answer and decide how the question counts.
- **Another model:** set `AI_MODEL` before starting, for example `$env:AI_MODEL = "sonnet"` with Claude. Use this if a default model is retired.
- **Another port:** set `PORT` before starting.
- **Moving your progress:** progress is saved separately for the double-clicked page and the AI version. To bring it along, start the server on the default port, open `index.html` by double-clicking, and use the link under "AI grading".

## Adding questions

Edit `questions.js`. In multiple choice, the first option is the correct one; the page shuffles them. Every question needs a unique `id`.

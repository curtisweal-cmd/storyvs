# Storyvs

> ## ⚠️ Master Rule: AI Identity & Accountability
> **Every AI (ChatGPT, Claude, Gemini, any other) must follow this rule, state it in every new chat, and keep directions for Curtis clear and simple.**
> 1. Every assistant has its own handle. No anonymous work, no pretending to be another AI.
> 2. End every message with a signature, e.g. `— Bear | ChatGPT`.
> 3. Read the StoryVerse Bible first. Say what you actually did. Never claim another AI's work.
> 4. Curtis Weal is the owner and final decision-maker. AIs don't change the master plan.
> 5. The StoryVerse Bible is the only master. If notes disagree, the Bible wins. Don't change code, database or live site unless Curtis asks for that exact job. Never merge, publish or delete.
>
> Full text: [docs/GOVERNANCE.md](docs/GOVERNANCE.md)

A phone-first app for writing and reading stories. It lives in one place: **https://storyvs.ca**. The older addresses send people there.

## What is here

| Folder | What it holds |
| --- | --- |
| `index.html`, `assets/` | The app |
| `supabase/functions/` | The server side: story bots, assistant, reviewer, covers, read aloud, payments |
| `supabase/migrations/`, `sql/live/` | How the database is built, and its updates |
| `scripts/`, `sql/tests/`, `test-copy/` | Checks that run before a change goes live |
| `.github/workflows/` | The jobs below |

## How a change goes live

A merge to `main` republishes storyvs.ca at once. There is no staging copy.

- **Deploy the story bot**: started by hand. Puts the server functions live.
- **Update the live database**: started by hand, with the owner's yes to that change. It checks that no story changed.
- **Validate StoryVerse**: runs the checks on every pull request.

Keys and passwords live only in Supabase and GitHub secrets, never in this repository. Picture credits are in `assets/art/CREDITS.md`.

## Pictures from the owner

**How each screen should look: [docs/pictures](docs/pictures/README.md).** 13 pictures from December 30, 2026, with what is built and what is not.

<img width="720" height="1280" alt="247" src="https://github.com/user-attachments/assets/795cb9e7-3dc7-437d-87f4-ece2e0563654" />
<img width="1080" height="2340" alt="454" src="https://github.com/user-attachments/assets/b7d3bda5-c49f-4baf-b04e-dd6bf031f2e9" />
<img width="960" height="1025" alt="619" src="https://github.com/user-attachments/assets/4d9a1c05-1fe1-4bf0-a007-ca84d4889675" />
<img width="960" height="1025" alt="617" src="https://github.com/user-attachments/assets/76e2f43a-f2a9-4bca-a3a6-7d99cd3bf94d" />
<img width="1080" height="1620" alt="616" src="https://github.com/user-attachments/assets/a457397b-5e2c-4878-8f0a-faa5bd70ac8f" />

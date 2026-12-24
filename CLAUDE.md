# Seaplane Simulator: project notes for Claude

## Workflow

- **Commit first.** Before starting any new task or change, commit the current
  finished work so each change lands in its own commit. Don't stack a new
  change on top of uncommitted work.
- **Every change to the game gets a Linear issue first.** If a code or asset
  change has no issue yet (for example, it came up in chat or as a follow-up
  to other work), propose one before starting: show the title, description,
  parent epic or issue, and label, and wait for the user's approval. Then
  create it, set it to In Progress, and start the work. Commit it with the
  issue ID as described below. Documentation and tooling changes (this file,
  skills) don't need an issue.
- **Brainstorm Discussions items with the user first.** Before starting any
  sub-issue of the Discussions epic (DUS-90), at any depth, ask the user for a
  brainstorming session: talk through the goals, options and open questions
  together. Then show the plan and wait for their approval. Only then set
  the issue to In Progress and start.

## Linear

Issues live in the "Seaplane Simulator" project of the DUS team. The team is
shared with Heliosphere, so always set the project on a new issue. Never file
seaplane work under Heliosphere's epics (DUS-2 to DUS-6).

| Epic | Issue | What goes in it |
| --- | --- | --- |
| Questions | DUS-88 | Things to clarify |
| Ideas | DUS-89 | Features to build |
| Discussions | DUS-90 | Brainstorm first, then build |
| Bugs | DUS-91 | Bugs found while playing |
| Housekeeping | DUS-92 | Repo and tooling |

Labels are Feature, Improvement and Bug. Epic is only for the five above.

## This repository is public

Anyone can read every file, commit message and author line, including old
versions. Before each commit, check the staged changes for personal details:
names, email addresses, account or chat links, paths from someone's computer,
keys, tokens and `.env` files. Leave them out of commit messages too, session
links included.

## Commit messages

Commit straight to `main` (no branches or pull requests). When a change
comes from a Linear issue, start the subject with the issue ID and end the
body with a keyword line (DUS-20 is only an example ID):

```
DUS-20: Add instant force stop

Pressing X now halts the ship immediately instead of coasting down.

Fixes DUS-20
```

- `Fixes DUS-20` for work that completes the issue, `Part of DUS-20` for
  partial work. Several issues: `Fixes DUS-20, DUS-21`.
- A change with no issue gets a plain subject and no keyword line.
- Linear's GitHub integration picks up pushed commits: it attaches each
  commit to the issues it names, and `Fixes` moves the issue to Done
  (usually within a minute). After pushing, check the issue. If the link
  or status didn't arrive, set it by hand and attach the GitHub commit link.

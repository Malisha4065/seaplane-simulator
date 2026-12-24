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
- **Raise the version with every game change.** The loading screen and menu
  show the version in `game/js/version.js`. In every commit that changes
  anything in `game/`, add one to `VERSION` and set `DATE` to that day. Read
  the number from the latest `main` just before committing, because another
  thread may have raised it. Tell the user the new number, so they can check
  it against the one on screen.
- **Brainstorm Discussions items with the user first.** Before starting any
  sub-issue of the Discussions epic (SEA-3), at any depth, ask the user for a
  brainstorming session: talk through the goals, options and open questions
  together. Then show the plan and wait for their approval. Only then set
  the issue to In Progress and start.

## Linear

Issues live in the "Seaplane Simulator" project of the SEA team, which belongs
to this game only. Heliosphere uses the DUS team, so never file seaplane work
there.

| Epic | Issue | What goes in it |
| --- | --- | --- |
| Questions | SEA-1 | Things to clarify |
| Ideas | SEA-2 | Features to build |
| Discussions | SEA-3 | Brainstorm first, then build |
| Bugs | SEA-4 | Bugs found while playing |
| Housekeeping | SEA-5 | Repo and tooling |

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
body with a keyword line (SEA-20 is only an example ID):

```
SEA-20: Add instant force stop

Pressing X now halts the ship immediately instead of coasting down.

Fixes SEA-20
```

- `Fixes SEA-20` for work that completes the issue, `Part of SEA-20` for
  partial work. Several issues: `Fixes SEA-20, SEA-21`.
- A change with no issue gets a plain subject and no keyword line.
- Linear's GitHub integration picks up pushed commits: it attaches each
  commit to the issues it names, and `Fixes` moves the issue to Done
  (usually within a minute). After pushing, check the issue. If the link
  or status didn't arrive, set it by hand and attach the GitHub commit link.

Commit as the repository's owner, with the GitHub noreply address, never a
personal one. Set this once in each clone, before the first commit:

```bash
git config user.name "Malisha4065"
git config user.email "128911037+Malisha4065@users.noreply.github.com"
```

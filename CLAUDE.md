# Dust Law

## Doc map

The doc standards come from the factory's standards plugin, which `.claude/settings.json` asks for.
Its `software-factory-standards:standards` skill holds the standards, their templates and the doc
check script.

| Doc | Path |
|---|---|
| Doc standards | The `software-factory-standards:standards` skill |
| Functional spec | `docs/functional-spec.md` |
| Technical spec | `docs/technical-spec.md` |
| Blueprints | `docs/blueprints/` |
| Doc check script | `check_docs.py` in the `software-factory-standards:standards` skill |
| GitHub standards | `github.md` in the `software-factory-standards:standards` skill |

Before you write, change or review a doc, or code that a doc describes, load the
`software-factory-standards:standards` skill and read it. If you can't load it, stop and say so in
your report. Don't write the docs from memory of the standards.

Before you start work on an issue, write, update or close an issue, name a branch, or write a PR's
title or description, read `github.md` in the `software-factory-standards:standards` skill.

Before you add, change or delete a code comment, move code that has comments, or review a change
that does, read `code-comments.md` in the `software-factory-standards:standards` skill.

Before you write or change a test, read `tests.md` in the `software-factory-standards:standards`
skill.

## When work is done

A change is done when `make check` passes.

## The check's config files

Claude Code asks the owner before a session merges a PR that changes one of the check's config files,
such as `eslint.config.mjs`, the tsconfigs and the `Makefile`. `software-factory.toml` lists them
all. It also asks before each edit to `.claude/settings.json` and the hook scripts. When a change to
one of these files is needed, say why in the PR's description. Never change one, or add a comment
that turns off a check, just to make the check pass (CS-3).

After each edit to a TypeScript file under `packages/`, a hook formats and lints it, so errors come
back right away.

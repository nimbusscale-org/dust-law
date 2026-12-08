# The project contract's three targets, in project-contract.md in the factory's standards plugin.
#
# Claude Code asks the owner before each edit to this file, so an agent can't weaken a check to
# make it pass (CS-3).
.PHONY: setup check test

# --ignore-scripts stops lefthook's install script from adding its git hooks to a factory run's
# copy of the repo. People add them with npx lefthook install.
setup:
	npm ci --ignore-scripts

# --config makes ESLint use this repo's config for every file. Otherwise an eslint.config.* in a
# package would replace it there, rules and all.
check:
	test "$$GITHUB_EVENT_NAME" != merge_group
	node_modules/.bin/prettier --check .
	node_modules/.bin/eslint --config eslint.config.mjs --max-warnings 0 .
	node_modules/.bin/tsc -b
	node_modules/.bin/vitest run --passWithNoTests
	node_modules/.bin/vite build packages/client

# With no FILE, Vitest runs as in make check, so make test runs the same tests. With a FILE, it
# leaves out --passWithNoTests, so a path that matches no test file fails instead of passing.
test:
	node_modules/.bin/vitest run $(or $(FILE),--passWithNoTests)

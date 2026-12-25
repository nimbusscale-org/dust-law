# The project contract's three targets, in project-contract.md in the factory's standards plugin.
#
# Claude Code asks the owner before a session merges a PR that changes this file, so an agent can't
# weaken a check to make it pass (CS-3).
.PHONY: setup check test

# --ignore-scripts stops lefthook's install script from adding its git hooks to a factory run's
# copy of the repo. People add them with npx lefthook install.
setup:
	npm ci --ignore-scripts

# --config makes ESLint use this repo's config for every file. Otherwise an eslint.config.* in a
# package would replace it there, rules and all.
check:
	node_modules/.bin/prettier --check .
	node_modules/.bin/eslint --config eslint.config.mjs --max-warnings 0 .
	node_modules/.bin/tsc -b
	node_modules/.bin/vitest run
	node_modules/.bin/vite build packages/client

# With a FILE, make test runs only that file's tests, and fails when the path matches no test file.
# Playwright runs a file under e2e/, and Vitest runs any other. With no FILE, make test runs the
# same tests as make check (TR-111-2).
test:
ifneq ($(filter e2e/% ./e2e/% $(CURDIR)/e2e/%,$(FILE)),)
	node_modules/.bin/playwright test $(FILE)
else
	node_modules/.bin/vitest run $(FILE)
endif

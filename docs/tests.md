**Draft** — the rules of the jump "tests a laptop runs" (ROADMAP); once
delivered, what stays goes to `.github/CONTRIBUTING.md`.

# Tests a laptop runs

The developer works on a laptop with little memory. The loop of work is one
module's tests (`make -C dev unit TESTS=…`), in seconds; the whole unit
suite before a commit, in well under a minute; the integration and the
package before a merge, and on every push in CI.

## What costs

Measured on the whole unit suite: the tests that build a site took most of
its time, and of a build, the encoding of the pictures. A copy of an example
starts with an empty `.cache/`, and a build then costs many times what it
does with a cache copied from an earlier build, as a copied cache is read in
any folder. The engine started as a process costs little next to that; it is
not what to save.

## Where a test goes

- **Unit** (`dev/test/*.test.js`, `make -C dev unit`, with the coverage):
  the engine's modules called in the test's own process. A small tool run
  by a module (`git`, `vips`) stays; the engine's own build does not.
- **Process** (`dev/test/process/*.test.js`, run by `make -C dev
  integration` after the examples, without the coverage): the engine run as
  an interface runs it, `engine/cli.js` and the builds it starts. Today
  `cli.test.js` and `client-guide.test.js`, and any `describe` of another
  file that starts a build or `cli.js`; a file moved keeps its name.


## The angle of a test

A test starts from a person and what they do: a step of a guide, an answer
of a spec, a refusal they can meet. Its name says that case in their words.

- **What the person sees is what is checked**: the files written, the line
  told, the status; not the path the code took to get there.
- **Real where it is cheap**: real files, a real build, the engine's own
  modules. A fake stands in only for what a test cannot have: a host, the
  network, a tool the test image lacks.
- **One test per case.** Variations of one rule (every spelling of
  `--help`) are one case; the parser's own tests hold the list.
- **A corner case earns a test only if it would do harm**: write outside its
  folder, lose a person's file, send what should not be sent, let private
  data out. One test per harm, not per branch.
- **One claim, one level**: a unit test and a process test never prove the
  same thing.
- **No test written for the coverage.** `make unit` reports it, with no
  floor. Google's reading serves as a guide
  ([Code Coverage Best Practices](https://testing.googleblog.com/2020/08/code-coverage-best-practices.html)):
  60 % acceptable, 75 % commendable, 90 % exemplary, more seldom worth the
  effort. A module far under is looked at, not filled.

## A build in a test

A file that builds copies its site from one built once, in its `before`:
the first build fills `.cache/`, every copy carries it. One cold build per
file, not one per test. A test that is about the cache itself starts from
an empty one, and says so.

## Parallel files

`node --test` runs as many files at once as the machine has cores, less
one. A ceiling (`--test-concurrency`) is worth setting only if it makes a run
faster or keeps its memory under 1.5 GB. Measured on the unit suite and on
the process tests, in the build image, each at Node's default and at lower
ceilings: the default is the fastest for both, and the peak memory of both
stays far below 1.5 GB, so no ceiling is set. `TEST_CONCURRENCY` in
`dev/make/test.mk` lowers it on a machine short of memory.

## Measured

Before and after, in the same state of the machine: the unit suite, with the
coverage, runs in seconds where it took many times longer next to the CLI
tests, and the process tests, with one cold build per file, run in well under a
minute, after the examples. The memory of a run was far below what a laptop has
already before: the jump saves time, not memory, and a laptop that is busy
still runs one suite at a time (`.github/CONTRIBUTING.md`).

"an animated image" in `images.test.js` takes a couple of seconds on its own;
it took many times that next to the CLI tests, which kept every core busy with
builds. Moved out of unit, they no longer slow it, and it needed no change. The
figures, before and after, are in the commit messages.

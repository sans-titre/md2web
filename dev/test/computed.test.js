import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createComputed } from "../../engine/lib/computed.js";
import { refuses } from "./support.js";

// The bricks of a theme: a project takes a value the theme computes, a text
// none; strip is a brick a text names, no page's.
const FIELDS = {
  project: { title: "text", year: "date", age: "computed" },
  text: { title: "text" },
  skeleton: {},
};
const fieldsOf = (brick) => ({ fields: FIELDS[brick], label: `theme/bricks/${brick}/brick.json` });
const BRICKS = ["project", "text", "skeleton"];
const plug = (functions) => createComputed(functions, BRICKS, fieldsOf);
const age = { project: (values) => ({ age: 2026 - values.year }) };

describe("createComputed", () => {
  test("a brick is handed what the theme computes, beside what the engine hands it", () => {
    const values = { title: "Signs", year: 2024 };
    assert.deepEqual(plug(age)("project", values, {}, "en"), { ...values, age: 2 });
  });

  test("a brick that declares nothing computed is handed its values as they are", () => {
    const values = { title: "About" };
    assert.equal(plug(age)("text", values, {}, "en"), values);
  });

  test("the function is given the values, the page and the language", () => {
    /** @type {any[]} */
    const seen = [];
    const computed = plug({
      project: (...given) => {
        seen.push(given);
        return { age: 1 };
      },
    });
    computed("project", { year: 2024 }, { slug: "signs" }, "de");
    assert.deepEqual(seen, [[{ year: 2024 }, { slug: "signs" }, "de"]]);
  });

  test("what the function is given is a copy: it cannot change the engine's data", () => {
    const page = { slug: "signs", linked: { people: [{ slug: "anna" }] } };
    const values = { year: 2024 };
    plug({
      project: (given, read) => {
        given.year = 0;
        read.linked.people.pop();
        return { age: 1 };
      },
    })("project", values, page, "en");
    assert.deepEqual(page.linked.people, [{ slug: "anna" }]);
    assert.equal(values.year, 2024);
  });

  test("what it returns is text, escaped, in a list or an object too; null stays null", () => {
    const made = plug({ project: () => ({ age: { a: ['<b> & "x"'], b: null, c: 3 } }) })(
      "project",
      {},
      {},
      "en",
    );
    assert.deepEqual(made.age, { a: ["&lt;b&gt; &amp; &quot;x&quot;"], b: null, c: 3 });
  });

  test("site.write() with nothing is no mistake, for a theme with nothing computed", () => {
    assert.doesNotThrow(() => createComputed({}, ["text"], fieldsOf));
  });
});

describe("createComputed, what it refuses", () => {
  /** @type {[string, any, RegExp][]} */
  const MISTAKES = [
    ["a computed field with no function for its brick", {}, /project[^\n]*"age"[^\n]*no function/],
    ["a function for a brick that declares nothing computed", { ...age, text: () => ({}) }, /text/],
    ["a function for a brick that is no page's", { ...age, strip: () => ({}) }, /strip/],
    ["a function that is not one", { project: { age: 1 } }, /project/],
  ];
  for (const [name, functions, message] of MISTAKES) {
    test(`${name} is refused, naming theme/computed.js`, () =>
      refuses(() => plug(functions), {
        message: new RegExp(`^theme/computed\\.js: [^\\n]*${message.source}`),
      }));
  }

  test("something other than an object is refused", () => {
    refuses(() => createComputed(() => ({}), BRICKS, fieldsOf), {
      message: /^theme\/computed\.js: /,
    });
  });

  /** @type {[string, any, RegExp][]} */
  const RETURNS = [
    ["a key the brick does not declare computed", { age: 1, title: "x" }, /"title"/],
    ["a declared one missing", {}, /no "age"/],
    ["something other than an object", "two", /returns an object/],
  ];
  for (const [name, made, message] of RETURNS) {
    test(`a function returning ${name} is refused, naming theme/computed.js and the brick`, () =>
      refuses(() => plug({ project: () => made })("project", {}, {}, "en"), {
        message: new RegExp(
          `^theme/computed\\.js: the function for project [^\\n]*${message.source}`,
        ),
      }));
  }
});

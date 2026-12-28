/* -*- Mode: js; js-indent-level: 2; -*- */
/*
 * Licensed under the New BSD license. See LICENSE or:
 * http://opensource.org/licenses/BSD-3-Clause
 */

const fs = require("fs");
const vm = require("vm");
const { SourceMapGenerator, SourceNode } = require("../source-map");
const { ArraySet } = require("../lib/array-set");
const binarySearch = require("../lib/binary-search");
const util = require("../lib/util");

exports["test removing individual and final source contents"] = function (
  assert
) {
  const map = new SourceMapGenerator();
  const sources = ["__proto__", "constructor"];
  sources.forEach((source, column) => {
    map.addMapping({
      source,
      generated: { line: 1, column },
      original: { line: 1, column: 0 },
    });
  });
  map.setSourceContent("__proto__", "first");
  map.setSourceContent("constructor", "");
  assert.deepEqual(map.toJSON().sourcesContent, ["first", ""]);

  map.setSourceContent("__proto__", null);
  assert.deepEqual(map.toJSON().sourcesContent, [null, ""]);
  map.setSourceContent("constructor", null);
  assert.ok(!("sourcesContent" in map.toJSON()));
  assert.deepEqual(map.toJSON().sources, sources);
};

exports["test missing generated and empty original positions"] = function (
  assert
) {
  const map = new SourceMapGenerator();
  const generated = { line: 1, column: 0 };
  assert.throws(() => map.addMapping({}), /"generated" is a required argument/);
  assert.throws(
    () => map.addMapping({ generated, original: {} }),
    /original.line and original.column are not numbers/
  );
  map.addMapping({ generated, original: null });
  assert.equal(map.toJSON().mappings, "A");
};

exports["test ordering mappings at the same generated position"] = function (
  assert
) {
  const compare = util.compareByGeneratedPositionsInflated;
  const mapping = {
    generatedLine: 1,
    generatedColumn: 0,
    source: "a.js",
    originalLine: 1,
    originalColumn: 0,
    name: "a",
  };
  for (const change of [
    { source: "b.js" },
    { source: null },
    { originalLine: 2 },
    { originalColumn: 1 },
    { name: "b" },
    { name: null },
  ]) {
    const later = { ...mapping, ...change };
    assert.ok(compare(mapping, later) < 0);
    assert.ok(compare(later, mapping) > 0);
  }
  assert.equal(compare(mapping, { ...mapping }), 0);
};

exports["test relative preserves opaque and cross-origin URLs"] = function (
  assert
) {
  const root = "https://example.org/src/";
  for (const target of [
    "data:text/plain,hello",
    "http://example.org/a.js",
    "https://example.net/a.js",
    "https://example.org:8080/a.js",
  ]) {
    assert.equal(util.relative(root, target), target);
  }
};

exports["test array set rejects missing entries and invalid indices"] =
  function (assert) {
    const set = ArraySet.fromArray(["a"]);
    assert.throws(() => set.indexOf("b"), /"b" is not in the set/);
    assert.throws(() => set.at(-1), /No element indexed by -1/);
    assert.throws(() => set.at(1), /No element indexed by 1/);
  };

exports["test binary search finds first duplicate and respects bias"] =
  function (assert) {
    const values = [2, 4, 4, 4, 8];
    const compare = (a, b) => a - b;
    const upper = binarySearch.LEAST_UPPER_BOUND;
    assert.equal(binarySearch.search(1, [], compare), -1);
    assert.equal(binarySearch.search(3, [2, 4, 6], compare, upper), 1);
    for (const [needle, lowerIndex, upperIndex] of [
      [1, -1, 0],
      [3, 0, 1],
      [4, 1, 1],
      [5, 1, 4],
      [9, 4, -1],
    ]) {
      assert.equal(binarySearch.search(needle, values, compare), lowerIndex);
      assert.equal(
        binarySearch.search(needle, values, compare, upper),
        upperIndex
      );
    }
  };

exports["test generated-only segment before mapped code"] = function (assert) {
  const map = new SourceMapGenerator();
  map.addMapping({
    generated: { line: 1, column: 4 },
    original: { line: 1, column: 0 },
    source: "a.js",
  });
  const consumer = {
    sources: [],
    eachMapping(callback) {
      callback({ generatedLine: 1, generatedColumn: 0 });
      callback({
        generatedLine: 1,
        generatedColumn: 4,
        originalLine: 1,
        originalColumn: 0,
        source: "a.js",
      });
    },
  };
  const node = SourceNode.fromStringWithSourceMap("var x", consumer);
  const result = node.toStringWithSourceMap();
  assert.equal(result.code, "var x");
  assert.equal(result.map.toString(), map.toString());
};

exports["test escaping prototype keys without null-prototype objects"] =
  function (assert) {
    // Simulate a legacy Object.create(null) without changing Node's globals.
    const filename = require.resolve("../lib/util");
    const legacy = {};
    vm.runInNewContext(
      fs.readFileSync(filename, "utf8"),
      {
        exports: legacy,
        Object: { create: () => ({}) },
      },
      { filename }
    );

    for (const key of ["__proto__", "$__proto__", "$$__proto__"]) {
      assert.equal(legacy.toSetString(key), "$" + key);
      assert.equal(legacy.fromSetString("$" + key), key);
    }
    for (const key of ["", "a", "constructor", "a__proto__", "a$__proto__"]) {
      assert.equal(legacy.toSetString(key), key);
      assert.equal(legacy.fromSetString(key), key);
    }
  };

exports["test mappings beyond the last line do not append code"] = function (
  assert
) {
  const consumer = {
    sources: [],
    eachMapping(callback) {
      callback({ generatedLine: 2, generatedColumn: 1 });
      callback({ generatedLine: 2, generatedColumn: 3 });
    },
  };
  const node = SourceNode.fromStringWithSourceMap("x", consumer);
  assert.equal(node.toString(), "x");
  assert.deepEqual(node.children, ["x"]);
};

exports["test missing source contents preserve index alignment"] = function (
  assert
) {
  const map = new SourceMapGenerator();
  assert.deepEqual(map._generateSourcesContent(["a.js", "b.js"], null), [
    null,
    null,
  ]);
};

// mozilla/source-map#444
exports["test empty source names retain mappings and source content"] =
  function (assert) {
    const node = new SourceNode(null, null, "", [
      "prefix",
      new SourceNode(1, 0, "", "code"),
      "suffix",
    ]);
    node.setSourceContent("", "original");
    const { code, map } = node.toStringWithSourceMap();
    assert.equal(code, "prefixcodesuffix");
    assert.deepEqual(map.toJSON(), {
      version: 3,
      sources: [""],
      sourcesContent: ["original"],
      names: [],
      mappings: "MAAA,I",
    });
  };

exports["test original positions require a source at construction"] = function (
  assert
) {
  for (const source of [null, undefined]) {
    assert.throws(
      () => new SourceNode(1, 0, source, "code"),
      /source is required/
    );
  }
  const node = new SourceNode(null, null, null, "code");
  assert.equal(node.toStringWithSourceMap().map.toJSON().mappings, "");
};

exports["test empty source names still require original positions"] = function (
  assert
) {
  const map = new SourceMapGenerator();
  const generated = { line: 1, column: 0 };
  assert.throws(
    () => map.addMapping({ generated, source: "" }),
    /Invalid mapping/
  );
};

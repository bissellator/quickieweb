// Publish invalidates the files it changed, not the whole site
// (admin/lib/invalidation.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import { invalidationPaths, invalidationPath, MAX_EXACT_PATHS, FOLDER_MAX } from "../admin/lib/invalidation.mjs";

test("a typical publish sends its exact paths, not a wildcard", () => {
  const keys = ["index.html", "feed.xml", "sitemap.xml", ...Array.from({ length: 6 }, (_, i) => `posts/p${i}/index.html`)].map((k) => `sites/acme/${k}`);
  const paths = invalidationPaths(keys, "/sites/acme/*");
  assert.equal(paths.length, 9);
  assert.ok(!paths.some((p) => p.includes("*")));
  assert.ok(paths.includes("/sites/acme/posts/p0/index.html"));
});

test("up to FOLDER_MAX paths stay exact, even all in one folder", () => {
  const keys = Array.from({ length: FOLDER_MAX }, (_, i) => `game/js/f${i}.js`);
  assert.equal(invalidationPaths(keys, "/*").length, FOLDER_MAX);
});

test("a busy folder collapses to the tightest folder wildcard; the rest stay exact", () => {
  const keys = [
    ...Array.from({ length: 30 }, (_, i) => `game/js/net/f${i}.js`),
    ...Array.from({ length: 5 }, (_, i) => `game/js/ui/u${i}.js`),
    "game/index.html", "index.html",
  ];
  const paths = invalidationPaths(keys, "/*");
  assert.ok(paths.includes("/game/js/net/*"));
  assert.ok(paths.includes("/game/js/ui/u0.js")); // a quiet sibling folder stays exact
  assert.ok(paths.includes("/index.html") && paths.includes("/game/index.html"));
  assert.equal(paths.length, 8);
});

test("a big game push is a handful of folder wildcards, scoped to the site", () => {
  const keys = [];
  for (const d of ["bodies", "skins", "wardrobe/a", "wardrobe/b", "wardrobe/c"]) for (let i = 0; i < 40; i++) keys.push(`sites/example/game/cast/${d}/${i}.glb`);
  for (let i = 0; i < 25; i++) keys.push(`sites/example/game/js/${i}.js`);
  const paths = invalidationPaths(keys, "/sites/example/*");
  assert.deepEqual(paths.sort(), [
    "/sites/example/game/cast/bodies/*", "/sites/example/game/cast/skins/*",
    "/sites/example/game/cast/wardrobe/a/*", "/sites/example/game/cast/wardrobe/b/*", "/sites/example/game/cast/wardrobe/c/*",
    "/sites/example/game/js/*",
  ]);
  // more busy folders than FOLDER_MAX under one parent: the parent goes instead
  const many = [];
  for (let d = 0; d < 25; d++) for (let i = 0; i < 25; i++) many.push(`g/cast/w${d}/${i}.webp`);
  assert.deepEqual(invalidationPaths(many, "/*"), ["/g/cast/*"]);
});

test("the site's own folder never collapses to a wildcard of its own", () => {
  const keys = Array.from({ length: 50 }, (_, i) => `sites/acme/p${i}.html`);
  assert.equal(invalidationPaths(keys, "/sites/acme/*").length, 50);
});

test("a key outside the site's wildcard fails loudly", () => {
  const keys = Array.from({ length: 30 }, (_, i) => `sites/acme/x/${i}.html`).concat("sites/other/a.html");
  assert.throws(() => invalidationPaths(keys, "/sites/acme/*"), /outside/);
});

test("a path changed and removed in one publish is sent once", () => {
  assert.deepEqual(invalidationPaths(["a.html", "a.html"], "/*"), ["/a.html"]);
});

test("only a re-render past the cap falls back to the site wildcard", () => {
  const keys = Array.from({ length: MAX_EXACT_PATHS + 1 }, (_, i) => `sites/acme/${i}.html`);
  assert.deepEqual(invalidationPaths(keys, "/sites/acme/*"), ["/sites/acme/*"]);
  assert.equal(invalidationPaths(keys.slice(1), "/sites/acme/*").length, MAX_EXACT_PATHS);
});

test("unsafe characters are URL-encoded, slashes kept", () => {
  assert.equal(invalidationPath("sites/acme/media/my photo#1.jpg"), "/sites/acme/media/my%20photo%231.jpg");
});

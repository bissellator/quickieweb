import { test } from "node:test";
import assert from "node:assert/strict";

import { renderStamp, staleReason } from "../admin/lib/render-stamp.mjs";

const site = (over = {}) => ({
  template: { id: "example", version: "", scope: "site" },
  theme: { "color.bg": "#fff" },
  site: { name: "Example" },
  access: { default: "public" },
  taxonomy: { categories: { a: { label: "A" } } },
  ...over,
});
const tpl = (version) => ({ manifest: { id: "example" }, version });

test("an unchanged site is not stale", () => {
  const s = renderStamp(site(), tpl("1.0.0"));
  assert.equal(staleReason(s, renderStamp(site(), tpl("1.0.0"))), null);
});

test("a newer version of a tracked template is reported as a template change", () => {
  const was = renderStamp(site(), tpl("1.0.0"));
  assert.equal(staleReason(was, renderStamp(site(), tpl("1.0.1"))),
    "the template changed (example@1.0.0 (site) -> example@1.0.1 (site))");
});

test("a theme, settings, access or taxonomy change is stale", () => {
  const was = renderStamp(site(), tpl("1.0.0"));
  for (const over of [
    { theme: { "color.bg": "#000" } },
    { site: { name: "Other" } },
    { access: { default: "members" } },
    { taxonomy: { categories: {} } },
  ]) {
    assert.equal(staleReason(was, renderStamp(site(over), tpl("1.0.0"))), "the site's settings or theme changed");
  }
});

test("no stamp at all is stale", () => {
  assert.match(staleReason(null, renderStamp(site(), tpl("1.0.0"))), /no record/);
});

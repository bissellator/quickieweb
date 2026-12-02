// Which CloudFront paths a publish invalidates (store.publish).
//
// A wildcard empties the cache for every file of the site, so the next reader
// of each page waits on the origin and every object is fetched again, even the
// hundreds a publish did not touch. One post usually changes a handful of files
// (the post, the home page, a tag page or two, the feed, the sitemap), so those
// exact paths are what gets invalidated.
//
// A publish that changes many files in one folder (a game's assets, a gallery,
// a re-render of posts/) sends that folder as one wildcard instead: CloudFront
// bills a wildcard as ONE path however many files it clears, and paths past
// the first 1000 a month are billed each. Only folders with more than
// FOLDER_MAX changed files collapse, and to the tightest folder that holds
// them (game/js/*, not game/*), so files the publish did not touch
// mostly stay cached. The site wildcard is the last resort, past MAX_EXACT_PATHS
// (CloudFront caps a request at 3000 file paths in flight per distribution).

export const MAX_EXACT_PATHS = 1000;
export const FOLDER_MAX = 20;

/** A key as an invalidation path: leading slash, each segment URL-encoded. */
export function invalidationPath(key) {
  return "/" + key.split("/").map((seg) => encodeURIComponent(seg)).join("/");
}

/**
 * @param {string[]} keys      object keys as the cache sees them, no leading slash
 * @param {string}   wildcard  the site-scoped wildcard, e.g. "/sites/acme/*" or "/*"
 * @returns {string[]}  exact paths (deduplicated), busy folders as "<folder>/*",
 *                      or [wildcard] past the cap
 */
export function invalidationPaths(keys, wildcard, { max = MAX_EXACT_PATHS, folderMax = FOLDER_MAX } = {}) {
  if (!wildcard.endsWith("/*")) throw new Error(`invalidationPaths: the wildcard must end in "/*" (got "${wildcard}")`);
  const paths = [...new Set(keys.map(invalidationPath))];
  if (paths.length <= folderMax) return paths;
  const base = wildcard.slice(0, -1); // "/sites/acme/" or "/"
  const outside = paths.filter((p) => !p.startsWith(base));
  if (outside.length) throw new Error(`invalidationPaths: ${outside[0]} is outside ${wildcard}`);
  const out = [...outside, ...collapse(paths.map((p) => p.slice(base.length)), base, folderMax, true)];
  return out.length > max ? [wildcard] : out;
}

// paths relative to `dir` (no leading slash) -> invalidation paths. A folder
// other than the site's own collapses to "<dir>*" when, after its subfolders
// have had their say, it still needs more than folderMax paths.
function collapse(rels, dir, folderMax, top) {
  const files = [], folders = new Map();
  for (const r of rels) {
    const i = r.indexOf("/");
    if (i < 0) files.push(dir + r);
    else {
      const seg = r.slice(0, i);
      if (!folders.has(seg)) folders.set(seg, []);
      folders.get(seg).push(r.slice(i + 1));
    }
  }
  const out = [...files];
  for (const [seg, sub] of folders) {
    out.push(...(sub.length <= folderMax ? sub.map((r) => `${dir}${seg}/${r}`) : collapse(sub, `${dir}${seg}/`, folderMax, false)));
  }
  return !top && out.length > folderMax ? [`${dir}*`] : out;
}

/** For the publish log: "3 path(s)", "2 path(s): /game/js/*, ..." naming the wildcards. */
export function describePaths(paths) {
  const wild = paths.filter((p) => p.endsWith("*"));
  if (!wild.length) return `${paths.length} path(s)`;
  const shown = wild.slice(0, 5).join(", ") + (wild.length > 5 ? `, +${wild.length - 5} more` : "");
  return `${paths.length} path(s), ${wild.length} wildcard(s): ${shown}`;
}

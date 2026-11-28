// Rebuild the openly licensed illustrative seed asset pool. Run from the repository root.
// Requires the existing API sharp dependency. No database or provider credentials are used.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, readdir, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const sharp = createRequire(new URL("../apps/api/package.json", import.meta.url))("sharp");
const root = new URL("../apps/web/public/media/demo-v3/", import.meta.url);
const cache = new URL("../.checks/demo-v3-search/", import.meta.url);
const userAgent =
  "UrbanKind-SeedAssets/1.0 (https://urbankind.thesudoer.com; openly licensed illustrative civic photographs)";
const groups = [
  [
    "issue-roads",
    20,
    [
      "intitle:pothole road -glacial -river -cave -geology -falls",
      '"damaged road"',
      '"broken road"',
    ],
  ],
  [
    "issue-waste",
    67,
    [
      '"street litter"',
      '"illegal dumping" street',
      '"garbage" street India',
      '"overflowing" bin',
      '"litter" sidewalk',
      '"garbage dump" India',
      '"fly tipping" road',
    ],
  ],
  [
    "issue-flooding",
    10,
    ['"flooded street" -"Flood Street"', '"waterlogged" street', '"flooded road" India'],
  ],
  ["issue-lighting", 10, ['"broken streetlight"', '"damaged street light"', '"streetlight" night']],
  [
    "issue-access",
    10,
    [
      '"broken sidewalk"',
      '"damaged pavement"',
      '"cracked pavement"',
      '"blocked sidewalk"',
      '"wheelchair ramp" street',
    ],
  ],
  [
    "issue-parks",
    63,
    [
      '"neglected park"',
      "intitle:litter park",
      '"broken bench"',
      '"damaged playground"',
      '"abandoned playground"',
      '"overgrown park"',
      '"broken fence" park',
      '"fallen tree" park',
      '"park vandalism"',
      '"dead tree" park',
      '"graffiti" playground',
      '"vandalised" park',
      '"damaged bench"',
      '"fallen tree" footpath',
    ],
  ],
  [
    "outcome",
    55,
    [
      '"park path"',
      '"clean street"',
      '"community garden"',
      '"urban garden"',
      '"public garden"',
      '"park bench"',
    ],
  ],
  [
    "event",
    48,
    [
      '"beach cleanup" volunteers',
      '"community cleanup" volunteers',
      '"tree planting" volunteers',
      '"community garden" volunteers',
      '"food distribution" volunteers',
      '"blood donation camp" India',
    ],
  ],
  [
    "organisation",
    17,
    ['"community garden"', '"community centre" India', '"community hall" India', '"urban garden"'],
  ],
  [
    "post",
    45,
    [
      '"neighborhood cleanup"',
      '"community meeting"',
      '"urban gardening"',
      '"community recycling"',
      '"volunteers" food bank',
      '"tree planting" school',
    ],
  ],
];
const rejectedTitles = new Set([
  "File:Haworth, Main Street, Litter bin with an attractive floral surround - geograph.org.uk - 7941988.jpg",
  "File:SANITATION TRUCK PASSES DOUBLE-PARKED AUTOMOBILES AND STREET LITTER ON 172ND STREET IN MANHATTAN - NARA - 549831.jpg",
  "File:Dumping & Camera - Chesnut Road N17.jpg",
  "File:Report illegal dumping (28668043691).jpg",
  "File:Accessible toilet waste bin Liverpool Street Station London England 01.jpg",
  "File:Wikimédia Community User Group Madagascar.png",
  "File:Twenty‐six Garden Apartment Houses Costing $3,000,000 to Be Built at Jackson Heights.png",
  "File:Gurgaon Sector-56 Community Centre Durga Puja in 2018.jpg",
  "File:Hampi, India, Community hall (sabha mandapa) of Vijaya Vitthala Temple.jpg",
]);
const relevantTitle = (group, title) =>
  !rejectedTitles.has(title) &&
  !/needy woman|homeless|dead body|injured person|screenshot|TWU .*community meeting|CapX session/i.test(
    title,
  ) &&
  !(group === "outcome" && /squirrel|duck|pigeon|bird|selfie|portrait/i.test(title)) &&
  !(
    group === "issue-parks" &&
    (/winter|leaf litter|litter of puppies|mended/i.test(title) ||
      (/litter/i.test(title) &&
        /bin|container|sign|collection/i.test(title) &&
        !/overflow|strewn|scattered|dump/i.test(title)))
  ) &&
  ({
    "issue-roads": /pothole|potholed|damaged road|broken road/i,
    "issue-waste": /litter|trash|waste|garbage|dump|rubbish|fly.tipp|mattress|couch/i,
    "issue-flooding": /flood|waterlog/i,
    "issue-lighting": /street.?light|street.?lamp|lighting/i,
    "issue-access": /sidewalk|pavement|footpath|wheelchair|ramp/i,
    "issue-parks":
      /(?=.*(?:park|playground|bench|tree|fence|garden))(?=.*(?:neglect|litter|broken|damag|abandon|overgrown|fallen|vandal|dead tree|graffiti))/i,
    outcome: /park|garden|tree|clean|volunteer|street|resurfac|pavement/i,
    event:
      /volunteer|clean.?up|tree.?plant|food.?distribut|blood.?donation|garden|community|cleaning/i,
    organisation: /community (?:garden|cent(?:re|er)|hall)|urban garden/i,
    post: /clean|community|garden|recycl|volunteer|tree.?plant|food.?bank/i,
  }[group]?.test(title) ??
    true);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const plain = (text = "") =>
  text
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(25000),
      });
      if (response.ok) return response;
      if (![429, 502, 503, 504].includes(response.status))
        throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (attempt === 2) throw error;
    }
    await pause(1500 * (attempt + 1));
  }
  throw new Error("Remote service remained unavailable");
}
async function search(query) {
  const path = new URL(`${sha256(query).slice(0, 20)}.json`, cache);
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {}
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrnamespace: "6",
    gsrlimit: "50",
    gsrsearch: `filetype:bitmap ${query}`,
    prop: "imageinfo",
    iiprop: "url|extmetadata|size|sha1|mime",
    iiurlwidth: "768",
  });
  const result = await (await request(`https://commons.wikimedia.org/w/api.php?${params}`)).json();
  const pages = Object.values(result.query?.pages ?? {}).sort((a, b) => a.index - b.index);
  await writeFile(path, JSON.stringify(pages));
  return pages;
}
async function perceptual(bytes) {
  const pixels = await sharp(bytes).resize(9, 8, { fit: "fill" }).greyscale().raw().toBuffer();
  let hash = 0n;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      hash = (hash << 1n) | BigInt(pixels[y * 9 + x] > pixels[y * 9 + x + 1]);
  return hash;
}
function distance(a, b) {
  let n = a ^ b,
    count = 0;
  while (n) {
    n &= n - 1n;
    count++;
  }
  return count;
}
async function optimize(bytes) {
  const source = sharp(bytes)
    .rotate()
    .resize({ width: 768, height: 640, fit: "inside", withoutEnlargement: true });
  for (const quality of [72, 62, 52, 42, 34]) {
    const result = await source.clone().jpeg({ quality, mozjpeg: true }).toBuffer();
    if (result.length <= 50 * 1024) return result;
  }
  for (const width of [640, 512, 384]) {
    const result = await sharp(bytes)
      .rotate()
      .resize({ width, height: Math.round(width * 0.78), fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 34, mozjpeg: true })
      .toBuffer();
    if (result.length <= 50 * 1024) return result;
  }
  throw new Error("Image cannot meet the asset size limit");
}
await mkdir(root, { recursive: true });
await mkdir(cache, { recursive: true });
let manifest;
try {
  manifest = JSON.parse(await readFile(new URL("sources.json", root), "utf8"));
} catch {
  manifest = [];
}
const refresh = new Set(
  (process.argv.find((argument) => argument.startsWith("--refresh="))?.slice(10) ?? "")
    .split(",")
    .filter(Boolean),
);
for (const entry of manifest.filter((item) => refresh.has(item.category)))
  await unlink(new URL(entry.file, root));
manifest = manifest.filter((item) => !refresh.has(item.category));
for (const entry of manifest.filter((item) => !relevantTitle(item.category, item.title))) {
  await unlink(new URL(entry.file, root));
  console.log(`REMOVE unrelated search result ${entry.title}`);
}
manifest = manifest.filter((item) => relevantTitle(item.category, item.title));
for (const entry of manifest.filter(
  (item) => item.type === "photograph" && item.bytes > 50 * 1024,
)) {
  const bytes = await optimize(await readFile(new URL(entry.file, root)));
  await writeFile(new URL(entry.file, root), bytes);
  const metadata = await sharp(bytes).metadata();
  Object.assign(entry, {
    sha256: sha256(bytes),
    bytes: bytes.length,
    width: metadata.width,
    height: metadata.height,
  });
}
const used = new Set(
  manifest.filter((entry) => entry.type === "photograph").map((entry) => entry.remoteSha1),
);
const hashes = new Set(manifest.map((entry) => entry.sha256));
const perceptions = [];
for (const entry of manifest.filter((entry) => entry.type === "photograph"))
  perceptions.push(await perceptual(await readFile(new URL(entry.file, root))));
const previousRoot = new URL("../apps/web/public/media/demo-v2/", import.meta.url);
for (const file of await readdir(previousRoot))
  if (/\.jpg$/i.test(file)) {
    const bytes = await readFile(new URL(file, previousRoot));
    hashes.add(sha256(bytes));
    perceptions.push(await perceptual(bytes));
  }
const previousSources = JSON.parse(await readFile(new URL("sources.json", previousRoot), "utf8"));
const usedTitles = new Set([...previousSources, ...manifest].map((entry) => entry.title));
const save = () =>
  writeFile(new URL("sources.json", root), JSON.stringify(manifest, null, 2) + "\n");
for (const [group, target, queries] of groups) {
  let count = manifest.filter((entry) => entry.category === group).length;
  for (const query of queries) {
    if (count >= target) break;
    const initialCount = count;
    const queryLimit = Math.ceil(target / Math.min(queries.length, 5));
    const pages = await search(query);
    const candidates = pages.filter((page) => {
      const info = page.imageinfo?.[0],
        meta = info?.extmetadata;
      return (
        info &&
        !used.has(info.sha1) &&
        !usedTitles.has(page.title) &&
        relevantTitle(group, page.title) &&
        info.width >= 400 &&
        info.height >= 280 &&
        /^image\/(jpeg|png|webp)$/.test(info.mime ?? "") &&
        /^(CC0|Public domain|CC BY(?:-SA)? [234]\.0)$/.test(meta?.LicenseShortName?.value ?? "") &&
        !/diagram|map of|satellite|logo|icon|drawing|cartoon|fossil|geolog|cave|glacial|potholing|tomb|grave|flood street|stained glass|painting|watercolor|illustration|portrait|trench warfare/i.test(
          page.title,
        )
      );
    });
    for (
      let offset = 0;
      offset < candidates.length && count < target && count - initialCount < queryLimit;
      offset += 4
    ) {
      const fetched = await Promise.all(
        candidates.slice(offset, offset + 4).map(async (page) => {
          const info = page.imageinfo[0],
            meta = info.extmetadata,
            download = (info.thumburl ?? info.url).split("?")[0];
          try {
            const original = Buffer.from(await (await request(download)).arrayBuffer());
            const bytes = await optimize(original);
            return {
              page,
              info,
              meta,
              download,
              bytes,
              digest: sha256(bytes),
              percept: await perceptual(bytes),
            };
          } catch (error) {
            console.log(`SKIP ${page.title}: ${error.message}`);
            return null;
          }
        }),
      );
      for (const result of fetched) {
        if (!result || count >= target || count - initialCount >= queryLimit) continue;
        const { page, info, meta, download, bytes, digest, percept } = result;
        if (used.has(info.sha1) || usedTitles.has(page.title)) continue;
        if (hashes.has(digest) || perceptions.some((known) => distance(known, percept) <= 4))
          continue;
        const nextNumber =
          Math.max(
            0,
            ...manifest
              .filter((entry) => entry.category === group)
              .map((entry) => Number(entry.file.match(/-(\d+)\.jpg$/)?.[1] ?? 0)),
          ) + 1;
        const file = `${group}-${String(nextNumber).padStart(3, "0")}.jpg`;
        count++;
        await writeFile(new URL(file, root), bytes);
        const size = await sharp(bytes).metadata();
        manifest.push({
          file,
          category: group,
          type: "photograph",
          title: page.title,
          source: info.descriptionurl,
          download,
          author: plain(
            meta.Artist?.value || meta.Credit?.value || "Creator not specified in Commons metadata",
          ),
          license: plain(meta.LicenseShortName.value),
          licenseUrl:
            meta.LicenseUrl?.value || "https://creativecommons.org/publicdomain/mark/1.0/",
          changes:
            "Resized, metadata stripped and JPEG encoded. Illustrative photograph only; not evidence of a real incident, event or resolution.",
          sha256: digest,
          remoteSha1: info.sha1,
          width: size.width,
          height: size.height,
          bytes: bytes.length,
        });
        used.add(info.sha1);
        usedTitles.add(page.title);
        hashes.add(digest);
        perceptions.push(percept);
        await save();
        console.log(`${group} ${count}/${target} ${page.title}`);
      }
      await pause(100);
    }
  }
  console.log(`TOTAL ${group}: ${count}/${target}`);
}
// Original SVG avatars are illustrations, not photographs of fictional people.
const colors = [
  "#2f6764",
  "#426fa2",
  "#8d566c",
  "#8a692f",
  "#5c5892",
  "#426d42",
  "#9c5e42",
  "#466976",
  "#6a633f",
  "#9c4d5a",
];
for (const [category, total] of [
  ["profile", 60],
  ["logo", 10],
])
  for (let i = 0; i < total; i++) {
    const file = `${category}-${String(i + 1).padStart(3, "0")}.svg`;
    if (manifest.some((entry) => entry.file === file)) continue;
    const color = colors[i % colors.length],
      accent = colors[(i * 3 + 2) % colors.length];
    const face = ["#f1c6a5", "#d6a57e", "#b87950", "#8e5637", "#e9b485", "#bd8c66"][
      Math.floor(i / 10) % 6
    ];
    const shape =
      category === "profile"
        ? `<path d="M26 128c0-35 17-51 38-51s38 16 38 51" fill="${color}"/><ellipse cx="64" cy="52" rx="25" ry="30" fill="${face}"/><path d="M39 49c-3-30 52-41 51-1l-11-15-39 21" fill="${["#302a2a", "#62412e", "#211f24", "#6b4c37"][i % 4]}"/><circle cx="55" cy="53" r="2" fill="#332b2b"/><circle cx="74" cy="53" r="2" fill="#332b2b"/><path d="M57 67q7 5 14 0" fill="none" stroke="#704c3d" stroke-width="2" stroke-linecap="round"/>${i % 3 === 0 ? '<path d="M43 52h17m8 0h17m-25 0h8" stroke="#313b45" stroke-width="2"/><rect x="45" y="45" width="16" height="13" rx="4" fill="none" stroke="#313b45" stroke-width="2"/><rect x="67" y="45" width="16" height="13" rx="4" fill="none" stroke="#313b45" stroke-width="2"/>' : ""}<path d="M49 92l15 ${8 + (i % 5)} 15-${8 + (i % 5)}" fill="none" stroke="${accent}" stroke-width="4"/>`
        : `<g transform="translate(64 64) rotate(${i * 17})"><rect x="-31" y="-31" width="62" height="62" rx="${6 + i * 2}" fill="${color}"/><circle r="${13 + i}" fill="none" stroke="white" stroke-width="4"/><path d="M-12 0l9 11 19-25" fill="none" stroke="white" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g><circle cx="${16 + i * 3}" cy="110" r="${4 + (i % 4)}" fill="${accent}"/>`;
    const bytes = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="${category === "profile" ? "Illustrated profile avatar" : "Original organisation mark"}"><rect width="128" height="128" rx="24" fill="${["#eef4f0", "#eef0f7", "#f7f0e9", "#f4edf1"][i % 4]}"/>${shape}</svg>\n`,
    );
    await writeFile(new URL(file, root), bytes);
    manifest.push({
      file,
      category,
      type: "original-svg",
      title:
        category === "profile"
          ? "Original illustrated profile avatar"
          : "Original geometric organisation mark",
      author: "UrbanKind",
      license: "CC0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      source: "Original code-native SVG illustration created for UrbanKind",
      changes:
        "Original vector artwork. Not a photograph of a real person or an existing organisation logo.",
      sha256: sha256(bytes),
      bytes: bytes.length,
    });
  }
for (const entry of manifest.filter(
  (item) => item.category === "profile" && item.type === "original-svg",
)) {
  const file = entry.file.replace(/\.svg$/, ".jpg");
  if (manifest.some((item) => item.file === file)) continue;
  const bytes = await sharp(await readFile(new URL(entry.file, root)))
    .flatten({ background: "#f5f5f0" })
    .jpeg({ quality: 88 })
    .toBuffer();
  await writeFile(new URL(file, root), bytes);
  manifest.push({
    ...entry,
    file,
    type: "original-avatar-raster",
    changes:
      "JPEG rendering of the matching original SVG avatar. Not counted as a distinct photographic source.",
    sha256: sha256(bytes),
    bytes: bytes.length,
  });
}
await save();
const paths = (category, type) =>
  manifest
    .filter((entry) => entry.category === category && (!type || entry.type === type))
    .map((entry) => `/media/demo-v3/${entry.file}`)
    .sort();
const assets = {
  issues: Object.fromEntries(
    groups
      .filter(([group]) => group.startsWith("issue-"))
      .map(([group]) => [group.slice(6), paths(group)]),
  ),
  outcomes: paths("outcome"),
  missions: paths("event"),
  covers: paths("organisation"),
  posts: paths("post"),
  avatars: paths("profile", "original-avatar-raster"),
  logos: paths("logo"),
};
await writeFile(
  new URL("../apps/api/src/services/showcase-assets.ts", import.meta.url),
  `import type { ShowcaseAssets } from "./showcase-types.ts";\n\n// Generated by scripts/fetch-seed-assets.mjs. Provenance: web/public/media/demo-v3/sources.json.\nexport const showcaseAssets: ShowcaseAssets = ${JSON.stringify(assets, null, 2)};\n`,
);
console.log(
  JSON.stringify({
    directory: fileURLToPath(root),
    total: manifest.length,
    photos: manifest.filter((entry) => entry.type === "photograph").length,
    groups: Object.fromEntries(
      [...groups.map(([group]) => group), "profile", "logo"].map((group) => [
        group,
        manifest.filter((entry) => entry.category === group).length,
      ]),
    ),
  }),
);

import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const read = (file) => readFileSync(file, "utf8");
const { version } = JSON.parse(read("package.json"));
assert.match(version, /^\d+\.\d+\.\d+$/);
for (const file of ["README.md", "CHANGELOG.md"]) {
  const latest = read(file).match(/^## (\d+\.\d+\.\d+) · /m);
  assert.equal(latest?.[1], version, file);
}

for (const browser of ["chrome", "edge"]) {
  const dir = join(".output", "check", browser + "-mv3");
  const manifest = JSON.parse(read(join(dir, "manifest.json")));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version_name, version);
  assert.equal(manifest.version, "1." + version);
  assert.deepEqual(manifest.permissions.toSorted(), ["activeTab", "alarms", "scripting", "storage"]);
  assert.deepEqual(manifest.optional_permissions.toSorted(), ["tabGroups", "tabs"]);
  assert.deepEqual(manifest.optional_host_permissions.toSorted(), ["http://*/*", "https://*/*"]);
  assert.deepEqual(manifest.host_permissions ?? [], []);
  assert.deepEqual(manifest.content_scripts ?? [], []);
  for (const file of ["dashboard.html", manifest.background.service_worker, ...Object.values(manifest.icons)]) {
    assert.ok(statSync(join(dir, file)).size > 0, file);
  }
  console.log(browser, version, manifest.version);
}

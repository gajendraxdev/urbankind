import test from "node:test";
import assert from "node:assert/strict";
import { settingsSection } from "../lib/settings-navigation.ts";
test("old profile bookmarks open Edit profile while privacy stays separate", () => {
  for (const value of [null, "Profile", "Public profile", "Edit profile", "unknown"])
    assert.equal(settingsSection(value), "Edit profile");
  for (const value of ["Privacy", "Notifications", "About"])
    assert.equal(settingsSection(value), value);
});

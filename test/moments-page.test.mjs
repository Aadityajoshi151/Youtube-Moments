import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { bootMoments, makeMoment, makeMoments } from "./helpers/boot.mjs";

describe("rendering", () => {
  test("lists saved moments, newest first", async (t) => {
    const page = await bootMoments({
      moments: [
        makeMoment({ note: "older", savedAt: 1000 }),
        makeMoment({ note: "newer", savedAt: 2000 }),
      ],
    });
    t.after(page.close);

    assert.deepEqual(page.headlines(), ["newer", "older"]);
    assert.equal(page.count(), "2 saved");
  });

  test("falls back to the video title when a moment has no note", async (t) => {
    const page = await bootMoments({
      moments: [makeMoment({ note: "", title: "Untitled clip" })],
    });
    t.after(page.close);

    assert.deepEqual(page.headlines(), ["Untitled clip"]);
  });

  test("shows the first-run empty state with nothing saved", async (t) => {
    const page = await bootMoments({ moments: [] });
    t.after(page.close);

    assert.equal(page.emptyHeading(), "No moments yet");
    assert.equal(page.count(), "No moments yet");
    assert.equal(page.$("#random").disabled, true);
  });

  test("shows the installed version in the footer", async (t) => {
    const page = await bootMoments({ version: "9.9.9" });
    t.after(page.close);

    assert.equal(page.$("#version").textContent, "v9.9.9");
  });

  test("re-renders when a moment is saved elsewhere", async (t) => {
    const page = await bootMoments({ moments: [makeMoment()] });
    t.after(page.close);
    assert.equal(page.items().length, 1);

    await page.externalChange([makeMoment(), makeMoment()]);
    assert.equal(page.items().length, 2);
  });
});

describe("search", () => {
  const corpus = [
    makeMoment({ note: "guitar solo", title: "Concert", channelName: "Band A" }),
    makeMoment({ note: "", title: "Cooking pasta", channelName: "Chef B" }),
    makeMoment({ note: "drum fill", title: "Rehearsal", channelName: "Band A" }),
  ];

  test("matches notes, titles and channel names, case-insensitively", async (t) => {
    const page = await bootMoments({ moments: corpus });
    t.after(page.close);

    await page.type("#search", "GUITAR");
    assert.equal(page.items().length, 1);

    await page.type("#search", "pasta");
    assert.equal(page.items().length, 1);

    await page.type("#search", "band a");
    assert.equal(page.items().length, 2);
  });

  test("shows a no-match empty state", async (t) => {
    const page = await bootMoments({ moments: corpus });
    t.after(page.close);

    await page.type("#search", "nothing matches this");
    assert.equal(page.items().length, 0);
    assert.equal(page.emptyHeading(), "No matches");
  });

  test("the clear button appears only with text, and resets the search", async (t) => {
    const page = await bootMoments({ moments: corpus });
    t.after(page.close);
    const clear = page.$("#searchClear");

    assert.equal(clear.hidden, true, "hidden on load");

    await page.type("#search", "guitar");
    assert.equal(clear.hidden, false);

    await page.click(clear);
    assert.equal(page.$("#search").value, "");
    assert.equal(clear.hidden, true);
    assert.equal(page.items().length, corpus.length);
    assert.equal(page.document.activeElement.id, "search", "focus returns to the field");
  });
});

describe("needs-label filter", () => {
  const mixed = [
    makeMoment({ note: "has a note", title: "Alpha" }),
    makeMoment({ note: "", title: "Beta" }),
    makeMoment({ note: "   ", title: "Gamma" }),
  ];

  test("is off by default and narrows to moments without a note", async (t) => {
    const page = await bootMoments({ moments: mixed });
    t.after(page.close);
    const toggle = page.$("#unlabeled");

    assert.equal(toggle.getAttribute("aria-pressed"), "false");
    assert.equal(page.items().length, 3);

    await page.click(toggle);
    assert.equal(toggle.getAttribute("aria-pressed"), "true");
    assert.deepEqual(page.headlines(), ["Gamma", "Beta"]);
  });

  test("treats a whitespace-only note as missing", async (t) => {
    const page = await bootMoments({ moments: [makeMoment({ note: "   ", title: "Blank" })] });
    t.after(page.close);

    await page.click("#unlabeled");
    assert.deepEqual(page.headlines(), ["Blank"]);
  });

  test("combines with search rather than replacing it", async (t) => {
    const page = await bootMoments({ moments: mixed });
    t.after(page.close);

    await page.click("#unlabeled");
    await page.type("#search", "Alpha");
    assert.equal(page.items().length, 0, "Alpha has a note, so the filter excludes it");
    assert.equal(page.emptyHeading(), "No matches");
  });

  test("has its own empty state when everything is labelled", async (t) => {
    const page = await bootMoments({ moments: [makeMoment({ note: "labelled" })] });
    t.after(page.close);

    await page.click("#unlabeled");
    assert.equal(page.emptyHeading(), "Nothing to label");
  });

  test("toggling off restores the full list", async (t) => {
    const page = await bootMoments({ moments: mixed });
    t.after(page.close);

    await page.click("#unlabeled");
    await page.click("#unlabeled");
    assert.equal(page.items().length, 3);
  });
});

describe("page size", () => {
  test("defaults to 10 per page", async (t) => {
    const page = await bootMoments({ moments: makeMoments(25) });
    t.after(page.close);

    assert.equal(page.items().length, 10);
    assert.equal(page.pagerVisible(), true);
  });

  test("switching the size re-renders and persists the choice", async (t) => {
    const page = await bootMoments({ moments: makeMoments(25) });
    t.after(page.close);

    await page.choose("#pageSize", "25");
    assert.equal(page.items().length, 25);
    assert.equal(page.store.pageSize, 25);
  });

  test("'all' shows everything and hides the pager", async (t) => {
    const page = await bootMoments({ moments: makeMoments(25) });
    t.after(page.close);

    await page.choose("#pageSize", "all");
    assert.equal(page.items().length, 25);
    assert.equal(page.pagerVisible(), false);
    assert.equal(page.store.pageSize, "all");
  });

  test("a stored preference is applied on load", async (t) => {
    const page = await bootMoments({ moments: makeMoments(25), pageSize: 50 });
    t.after(page.close);

    assert.equal(page.$("#pageSize").value, "50");
    assert.equal(page.items().length, 25);
  });

  test("a stored 'all' preference is applied on load", async (t) => {
    const page = await bootMoments({ moments: makeMoments(12), pageSize: "all" });
    t.after(page.close);

    assert.equal(page.$("#pageSize").value, "all");
    assert.equal(page.items().length, 12);
    assert.equal(page.pagerVisible(), false);
  });
});

describe("pagination", () => {
  test("splits moments across pages and navigates between them", async (t) => {
    const page = await bootMoments({ moments: makeMoments(25) });
    t.after(page.close);

    assert.equal(page.currentPage(), "1");
    const firstPage = page.headlines();

    const two = page.$$(".pager__btn").find((b) => b.textContent === "2");
    await page.click(two);

    assert.equal(page.currentPage(), "2");
    assert.notDeepEqual(page.headlines(), firstPage);
    assert.equal(page.items().length, 10);
  });

  test("the last page holds the remainder", async (t) => {
    const page = await bootMoments({ moments: makeMoments(25) });
    t.after(page.close);

    const three = page.$$(".pager__btn").find((b) => b.textContent === "3");
    await page.click(three);
    assert.equal(page.items().length, 5);
  });

  test("no pager when everything fits on one page", async (t) => {
    const page = await bootMoments({ moments: makeMoments(4) });
    t.after(page.close);

    assert.equal(page.pagerVisible(), false);
  });

  test("searching from a later page snaps back to page 1", async (t) => {
    const page = await bootMoments({ moments: makeMoments(25) });
    t.after(page.close);

    await page.click(page.$$(".pager__btn").find((b) => b.textContent === "3"));
    assert.equal(page.currentPage(), "3");

    await page.type("#search", "Video");
    assert.equal(page.currentPage(), "1");
  });
});

describe("import", () => {
  test("merges new moments and skips ones already present", async (t) => {
    const existing = makeMoment({ id: "keep-me", note: "existing" });
    const page = await bootMoments({ moments: [existing] });
    t.after(page.close);

    const incoming = [existing, makeMoment({ id: "fresh", note: "imported" })];
    await page.importJSON(JSON.stringify(incoming));

    assert.equal(page.items().length, 2);
    assert.match(page.status(), /Imported 1/);
    assert.match(page.status(), /1 duplicate/);
  });

  test("skips entries missing a url or timestamp", async (t) => {
    const page = await bootMoments({ moments: [] });
    t.after(page.close);

    await page.importJSON(
      JSON.stringify([
        { note: "no url at all" },
        { url: "https://www.youtube.com/watch?v=x", timestamp: "not a number" },
        makeMoment({ id: "valid" }),
      ]),
    );

    assert.equal(page.items().length, 1);
    assert.match(page.status(), /2 invalid/);
  });

  test("fills in missing fields rather than storing them undefined", async (t) => {
    const page = await bootMoments({ moments: [] });
    t.after(page.close);

    await page.importJSON(
      JSON.stringify([{ url: "https://www.youtube.com/watch?v=abc123&t=30s", timestamp: 30 }]),
    );

    const [saved] = page.store.moments;
    assert.equal(saved.videoId, "abc123", "video id derived from the url");
    assert.equal(saved.note, "");
    assert.equal(saved.title, "");
    assert.ok(typeof saved.id === "string" && saved.id.length > 0);
    assert.ok(Number.isFinite(saved.savedAt));
  });

  test("reports a file that is not JSON", async (t) => {
    const page = await bootMoments({ moments: [] });
    t.after(page.close);

    await page.importJSON("this is not json");
    assert.match(page.status(), /valid JSON/);
  });

  test("reports a JSON file that is not a list", async (t) => {
    const page = await bootMoments({ moments: [] });
    t.after(page.close);

    await page.importJSON(JSON.stringify({ moments: [] }));
    assert.match(page.status(), /isn't a Moments export/);
  });
});

describe("export", () => {
  test("writes every saved moment as JSON", async (t) => {
    const moments = makeMoments(3);
    const page = await bootMoments({ moments });
    t.after(page.close);

    await page.click("#export");

    const [blob] = page.exported();
    assert.ok(blob, "a download was produced");
    const parsed = JSON.parse(await blob.text());
    assert.equal(parsed.length, 3);
    assert.deepEqual(
      parsed.map((m) => m.id),
      moments.map((m) => m.id),
    );
  });
});

describe("per-moment actions", () => {
  test("copy puts the moment's link on the clipboard", async (t) => {
    const moment = makeMoment();
    const page = await bootMoments({ moments: [moment] });
    t.after(page.close);

    await page.click('[data-action="copy"]');
    assert.deepEqual(page.clipboard, [moment.url]);
  });

  test("share copies a message containing the link", async (t) => {
    const moment = makeMoment();
    const page = await bootMoments({ moments: [moment] });
    t.after(page.close);

    await page.click('[data-action="share"]');
    assert.equal(page.clipboard.length, 1);
    assert.ok(page.clipboard[0].includes(moment.url));
    assert.ok(page.clipboard[0].length > moment.url.length, "includes a message, not just the url");
  });

  test("editing a label saves it", async (t) => {
    const page = await bootMoments({ moments: [makeMoment({ note: "before" })] });
    t.after(page.close);

    await page.click('[data-action="edit"]');
    const textarea = page.$("textarea[data-editor]");
    assert.equal(textarea.value, "before");

    textarea.value = "after";
    await page.click('[data-action="save"]');

    assert.deepEqual(page.headlines(), ["after"]);
    assert.equal(page.store.moments[0].note, "after");
  });

  test("cancelling an edit leaves the label alone", async (t) => {
    const page = await bootMoments({ moments: [makeMoment({ note: "before" })] });
    t.after(page.close);

    await page.click('[data-action="edit"]');
    page.$("textarea[data-editor]").value = "discarded";
    await page.click('[data-action="cancel"]');

    assert.deepEqual(page.headlines(), ["before"]);
    assert.equal(page.store.moments[0].note, "before");
  });

  test("delete removes the moment once confirmed", async (t) => {
    const page = await bootMoments({ moments: makeMoments(2) });
    t.after(page.close);

    await page.click('[data-action="delete"]');
    assert.equal(page.items().length, 1);
    assert.equal(page.store.moments.length, 1);
  });

  test("delete does nothing when the confirmation is declined", async (t) => {
    const page = await bootMoments({ moments: makeMoments(2), confirmDeletes: false });
    t.after(page.close);

    await page.click('[data-action="delete"]');
    assert.equal(page.items().length, 2);
    assert.equal(page.store.moments.length, 2);
  });
});

describe("play a random moment", () => {
  test("opens one of the saved moments in a new tab", async (t) => {
    const moments = makeMoments(5);
    const page = await bootMoments({ moments });
    t.after(page.close);

    await page.click("#random");

    assert.equal(page.opened.length, 1);
    assert.ok(
      moments.some((m) => m.url === page.opened[0]),
      "opened url belongs to a saved moment",
    );
  });

  test("is disabled when there is nothing to play", async (t) => {
    const page = await bootMoments({ moments: [] });
    t.after(page.close);

    assert.equal(page.$("#random").disabled, true);
  });
});

describe("storage warning", () => {
  test("the info button describes what deletes moments", async (t) => {
    const page = await bootMoments({ moments: [] });
    t.after(page.close);

    const button = page.$(".info");
    const tip = page.$("#storageInfo");

    assert.equal(button.getAttribute("aria-describedby"), tip.id);
    assert.equal(tip.getAttribute("role"), "tooltip");

    const text = tip.textContent.replace(/\s+/g, " ");
    assert.match(text, /Clear cookies and site data/);
    assert.match(text, /uninstall the extension/);
    assert.match(text, /does not affect them/);
  });
});

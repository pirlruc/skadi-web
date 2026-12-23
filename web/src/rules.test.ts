import assert from "node:assert/strict";
import test from "node:test";

import { discover, NO_FILTERS } from "./discover.ts";
import { drawProfile, sampleAt } from "./elevation.ts";
import { nextStates } from "./enrollments.ts";
import {
  formatCents,
  formatPace,
  formatTime,
  fromLocalInput,
  isOver,
  parseTime,
  toLocalInput,
} from "./format.ts";
import { changeName, raceTone, reputation, statusTone, auditAction } from "./labels.ts";
import { priceNow, teamShare } from "./pricing.ts";
import { pointsOf, rank, totalOf, withWeights } from "./ranking.ts";
import { courseOf } from "./resultEntry.ts";
import { cards, race, ranking, scoring } from "./test/data.ts";
import { safeHref } from "./urls.ts";
import { expiring, problems, validTaxNumber } from "./vault/fields.ts";
import { signupExpiry } from "./vault/share.ts";

test("times are read in every usual form", () => {
  const good: [string, number][] = [
    ["1:23:45", 5025],
    ["45:10", 2710],
    ["1h05:09", 3909],
    ["00:40:10.35", 2410],
    ["100:00:00", 360000],
  ];
  assert.deepEqual(
    good.map(([text]) => parseTime(text)),
    good.map(([, seconds]) => seconds),
  );
  assert.deepEqual(["", "DNF", "0:00", "1:99", "12"].map(parseTime), [
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.deepEqual(
    [formatTime(3599.6), formatPace(299.7), formatCents(null)],
    ["1:00:00", "5:00 /km", "—"],
  );
});

test("Lisbon time survives the change to summer time", () => {
  for (const local of ["2027-01-10T09:00", "2027-07-10T09:00", "2027-03-28T02:30"]) {
    assert.equal(toLocalInput(fromLocalInput(local)!), local);
  }
  // This hour does not exist, so the nearest one counts.
  assert.equal(fromLocalInput("2027-03-28T01:30"), "2027-03-28T01:30:00.000Z");
  assert.equal(fromLocalInput(""), null);
  assert.deepEqual([isOver(null), isOver("2020-01-01T00:00:00Z")], [false, true]);
});

test("the price depends on the moment, the distance, and the license", () => {
  const at = (day: number) => Date.UTC(2027, 0, day);
  const iso = (day: number) => new Date(at(day)).toISOString();
  const window = { id: "x", opens_at: iso(1), closes_at: iso(10), price_eur: "10.10" };
  const facts = {
    ...race.facts,
    enrollment_windows: [
      { ...window, phase_name: "A", insurance_cents: 200 },
      { ...window, opens_at: iso(10), closes_at: iso(20), price_eur: "15" },
    ],
  };
  assert.deepEqual(priceNow(facts, "any", false, at(5)), {
    phase: "A",
    cents: 1210,
    ends: iso(10),
    next: 1500,
  });
  assert.deepEqual(priceNow(facts, null, true, at(12)), {
    phase: "",
    cents: 1500,
    ends: iso(20),
    next: null,
  });
  assert.equal(priceNow(facts, null, false, at(25)), null);
  assert.equal(priceNow({ ...race.facts, enrollment_windows: undefined }, null, false), null);
  assert.deepEqual(
    [
      teamShare({ subsidy_kind: "percent", subsidy_value: 33 }, 1000),
      teamShare({ subsidy_kind: "cap", subsidy_value: 2000 }, 1000),
      teamShare({ subsidy_kind: "none", subsidy_value: 0 }, 1000),
    ],
    [330, 1000, 0],
  );
});

test("scores follow the weights, as on the server", () => {
  const { score } = ranking.items[0]!;
  const plain = { ...scoring, normalize: false, clash_penalty: undefined };
  assert.equal(totalOf(scoring, [30, 20, 10, 0, 40], score), 48);
  assert.equal(totalOf(plain, [60, 0, 0, 0, 0], score), 50);
  assert.equal(totalOf(scoring, [0, 0, 0, 0, 0], score), 0);
  assert.deepEqual(
    pointsOf(scoring, [], { ...score, parts: [] }).map((item) => item.points),
    [0, 0, 0, 0, 0],
  );
  assert.deepEqual(
    withWeights(scoring, [1]).criteria.map((rule) => rule.weight),
    [1, 20, 10, 0, 40],
  );
});

test("races without a known place or score come last", () => {
  const ranked = rank(scoring, [30, 20, 10, 0, 40], ranking.items.slice(0, 1));
  const order = (sort: "score" | "near" | "date") =>
    discover([cards[1]!, cards[0]!], ranked, { ...NO_FILTERS, sort }).map((race) => race.id);
  assert.deepEqual(order("near"), [cards[0]!.id, cards[1]!.id]);
  assert.deepEqual(order("score"), [cards[0]!.id, cards[1]!.id]);
  assert.deepEqual(discover(cards, ranked, { ...NO_FILTERS, near: 60 }).length, 1);
  assert.deepEqual(
    discover([cards[0]!, { ...cards[0]!, id: "b" }], new Map(), { ...NO_FILTERS, sort: "near" })
      .length,
    2,
  );
});

test("a height profile needs at least two points", () => {
  assert.equal(drawProfile([]), null);
  assert.equal(drawProfile([[0, 5]]), null);
  assert.equal(
    drawProfile([
      [0, 5],
      [0, 6],
    ]),
    null,
  );
  assert.equal(sampleAt([], 0.5), null);
  assert.deepEqual(
    sampleAt(
      [
        [0, 1],
        [10, 2],
      ],
      7,
    ),
    [10, 2],
  );
});

test("unknown codes stay readable", () => {
  assert.deepEqual(
    [changeName("x"), reputation("UTMB_Index"), raceTone("x"), statusTone("x")],
    ["x", "UTMB Index", "neutral", "neutral"],
  );
  assert.deepEqual(nextStates("x"), [["x", "x"]]);
  assert.deepEqual(
    [safeHref("javascript:alert(1)"), safeHref(null), safeHref(" https://a.example/x ")],
    [null, null, "https://a.example/x"],
  );
  assert.deepEqual(courseOf({ id: "a", name: "A", distance_km: 5 }), {
    distance_name: "A",
    distance_km: 5,
    elevation_gain_m: null,
  });
});

test("documents are checked, and a warning comes 30 days before their end", () => {
  assert.deepEqual(
    [
      validTaxNumber("123456789"),
      validTaxNumber("123456780"),
      validTaxNumber("012345678"),
      validTaxNumber("100000010"),
    ],
    [true, false, false, true],
  );
  assert.deepEqual(problems({ tax_number: "X1", nationality: "ES" }), {});
  assert.deepEqual(
    Object.keys(problems({ tax_number: "1", nationality: "Portugal", phone: "9" })).sort(),
    ["nationality", "phone"],
  );
  assert.deepEqual(Object.keys(problems({ tax_number: "1" })), ["tax_number"]);
  assert.deepEqual(
    expiring({ license_expiry: "2027-01-01", medical_expiry: "2027-03-01" }, "2027-01-10").map(
      (item) => [item.name, item.expired],
    ),
    [["license_expiry", true]],
  );
});

test("a share on sign-up ends 72 hours after the deadline, and within 30 days", () => {
  const now = Date.UTC(2027, 0, 1);
  const hours = (deadline: string | null) =>
    Math.round((signupExpiry(deadline, now).getTime() - now) / 3_600_000);
  assert.deepEqual(
    [
      hours(null),
      hours("2027-01-05T00:00:00Z"),
      hours("2027-06-01T00:00:00Z"),
      hours("2026-12-01T00:00:00Z"),
    ],
    [72, 168, 720, 72],
  );
});

test("an audit action that the app does not know yet still reads", () => {
  assert.match(auditAction("merged"), /juntada a outra/);
  assert.equal(auditAction("something_new"), "houve uma alteração (something_new)");
});

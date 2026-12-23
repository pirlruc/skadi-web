import assert from "node:assert/strict";
import test from "node:test";

import { expiring, fieldLabel, FIELDS, problems, tidy, USUAL, validTaxNumber } from "./fields.ts";

const byName = new Map(FIELDS.map((field) => [field.name as string, field]));
const optionsOf = (name: string) => byName.get(name)?.options ?? [];

test("a usual registration form asks for these fields, in this order", () => {
  assert.deepEqual(USUAL, [
    "full_name",
    "birth_date",
    "gender",
    "nationality",
    "id_document",
    "tax_number",
    "phone",
    "emergency_contact",
    "shirt_size",
    "license_number",
  ]);
  assert.deepEqual(
    FIELDS.map((field) => field.name),
    [...USUAL, "license_expiry", "medical_expiry", "meal_preference"],
  );
});

test("every field has its own label, and help is never empty", () => {
  const labels = FIELDS.map((field) => field.label);
  assert.ok(labels.every((label) => label.trim()));
  assert.equal(new Set(labels).size, FIELDS.length);
  const helped = FIELDS.filter((field) => field.help !== undefined);
  assert.deepEqual(
    helped.map((field) => field.name),
    ["nationality", "tax_number", "phone", "emergency_contact", "meal_preference"],
  );
  assert.ok(helped.every((field) => field.help?.trim()));
});

test("each field uses the input that fits its value", () => {
  const namesOf = (type: string) =>
    FIELDS.filter((field) => field.type === type).map((field) => field.name);
  assert.deepEqual(namesOf("date"), ["birth_date", "license_expiry", "medical_expiry"]);
  assert.deepEqual(namesOf("select"), ["gender", "shirt_size"]);
  assert.deepEqual(namesOf("tel"), ["phone"]);
  assert.deepEqual(namesOf("text"), [
    "full_name",
    "nationality",
    "id_document",
    "tax_number",
    "emergency_contact",
    "license_number",
    "meal_preference",
  ]);
});

test("the browser is told the purpose of the personal fields (WCAG 2.2, 1.3.5)", () => {
  const purposes = FIELDS.filter((field) => field.autoComplete !== undefined).map((field) => [
    field.name,
    field.autoComplete,
  ]);
  assert.deepEqual(Object.fromEntries(purposes), {
    full_name: "name",
    birth_date: "bday",
    nationality: "country",
    phone: "tel",
  });
});

test("the choices are offered in order, each with a name", () => {
  assert.deepEqual(
    optionsOf("gender").map(([value]) => value),
    ["F", "M", "X"],
  );
  assert.ok(optionsOf("gender").every(([, label]) => label.trim()));
  assert.deepEqual(
    optionsOf("shirt_size"),
    ["XXS", "XS", "S", "M", "L", "XL", "XXL"].map((size) => [size, size]),
  );
});

test("an unknown field is named by itself", () => {
  assert.equal(fieldLabel("tax_number"), "NIF");
  assert.equal(fieldLabel("something_else"), "something_else");
});

test("a tax number has nine digits, no leading zero, and a control digit", () => {
  assert.equal(validTaxNumber("123456789"), true);
  assert.equal(validTaxNumber("123456780"), false);
  // Each of these has a matching control digit, and is refused for its shape alone.
  assert.equal(validTaxNumber("000000000"), false);
  assert.equal(validTaxNumber("1234567890"), false);
  assert.equal(validTaxNumber("0100000030"), false);
});

test("a country is exactly two capital letters", () => {
  const refused = (nationality: string) => "nationality" in problems({ nationality });
  assert.equal(refused("PT"), false);
  assert.deepEqual(["P", "PTX", "XPT", "1PT", "PT1", "pt"].filter(refused), [
    "P",
    "PTX",
    "XPT",
    "1PT",
    "PT1",
    "pt",
  ]);
});

test("a phone number has a country code and 7 to 15 digits", () => {
  const refused = (phone: string) => "phone" in problems({ phone });
  assert.deepEqual(["+1234567", "+351912345678", "+123456789012345"].filter(refused), []);
  const bad = [
    "+123456",
    "+1234567890123456",
    "+0351912345678",
    "351912345678",
    "x+351912345678",
    "+351912345678x",
    "+3abcdefgh",
  ];
  assert.deepEqual(bad.filter(refused), bad);
});

test("spaces are removed from codes and numbers, and only trimmed elsewhere", () => {
  assert.deepEqual(
    tidy({
      phone: " +351 912 345 678 ",
      tax_number: "123 456 789",
      nationality: " p t ",
      full_name: "  Ana da Silva ",
      id_document: " 00000000 0 ZZ0 ",
      meal_preference: "   ",
    }),
    {
      phone: "+351912345678",
      tax_number: "123456789",
      nationality: "PT",
      full_name: "Ana da Silva",
      id_document: "00000000 0 ZZ0",
    },
  );
});

test("a document is announced from 30 days before it ends", () => {
  const today = "2027-01-01";
  const found = (day: string) => expiring({ license_expiry: day }, today);
  const notice = (day: string, expired: boolean) => [
    { name: "license_expiry", label: fieldLabel("license_expiry"), day, expired },
  ];
  assert.deepEqual(found("2026-12-31"), notice("2026-12-31", true));
  assert.deepEqual(found(today), notice(today, false));
  assert.deepEqual(found("2027-01-31"), notice("2027-01-31", false));
  assert.deepEqual(found("2027-02-01"), []);
  assert.deepEqual(expiring({}, today), []);
});

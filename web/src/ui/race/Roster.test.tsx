import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, render, screen } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { Roster } from "./Roster.tsx";

const entryOf = (runners: object[]) => ({ runners }) as unknown as Schemas["SeasonRace"];

test("a race without runners invites the first one, and a cancelled runner is not counted", () => {
  cleanup();
  render(
    <Roster
      entry={entryOf([{ user_id: "1", alias: "Rui", status: "cancelled", distance_name: "10 km" }])}
    />,
  );
  assert.ok(screen.getByText(/Ainda ninguém/));
  assert.equal(screen.queryByText("Rui"), null);
  cleanup();
});

test("runners are listed by distance, and one without a distance is named so", () => {
  cleanup();
  render(
    <Roster
      entry={entryOf([
        { user_id: "1", alias: "Ana", status: "confirmed", distance_name: "21 km" },
        { user_id: "2", alias: "Rui", status: "confirmed", distance_name: "" },
      ])}
    />,
  );
  assert.ok(screen.getByText("Quem vai? (2)"));
  assert.ok(screen.getByText("21 km"));
  assert.ok(screen.getByText("Distância por escolher"));
  assert.ok(screen.getByText("Rui", { exact: false }));
  cleanup();
});

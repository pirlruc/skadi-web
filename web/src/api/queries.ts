/** What pages read. One place keeps the keys of the cache and the addresses together. */

import { queryOptions } from "@tanstack/react-query";

import { allPages } from "./paging.ts";
import { ask, askPage, Problem, type Api, type Schemas } from "./client.ts";

type Window = { first?: string; last?: string };

function team(teamId: string) {
  return { params: { path: { team_id: teamId } } };
}

function race(teamId: string, raceId: string) {
  return { params: { path: { team_id: teamId, race_id: raceId } } };
}

async function readMe(api: Api): Promise<Schemas["Me"] | null> {
  try {
    const me = await ask(api.GET("/api/v1/auth/me"));
    api.trust(me.csrf_token);
    return me;
  } catch (error) {
    if (error instanceof Problem && error.status === 401) {
      return null;
    }
    throw error;
  }
}

/** Build the reads for one client. */
export function reads(api: Api) {
  return {
    me: () => queryOptions({ queryKey: ["me"], queryFn: () => readMe(api) }),
    sessions: () =>
      queryOptions({
        queryKey: ["sessions"],
        queryFn: () => ask(api.GET("/api/v1/auth/sessions")),
      }),
    team: (id: string) =>
      queryOptions({
        queryKey: ["team", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}", team(id))),
      }),
    members: (id: string) =>
      queryOptions({
        queryKey: ["members", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/members", team(id))),
      }),
    invitations: (id: string) =>
      queryOptions({
        queryKey: ["invitations", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/invitations", team(id))),
      }),
    teamKey: (id: string) =>
      queryOptions({
        queryKey: ["team-key", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/key", team(id))),
      }),
    races: (id: string, query: Window = {}) =>
      queryOptions({
        queryKey: ["races", id, query],
        queryFn: async () => {
          const { items } = await allPages(async (cursor) => {
            const { data, response } = await askPage(
              api.GET("/api/v1/teams/{team_id}/races", {
                params: { path: { team_id: id }, query: { ...query, cursor } },
              }),
            );
            return { items: data, next: response.headers.get("X-Next-Cursor"), whole: data };
          });
          return items;
        },
      }),
    race: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["race", id, raceId],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}", race(id, raceId))),
      }),
    changes: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["changes", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/changes", race(id, raceId))),
      }),
    elevation: (id: string, raceId: string, distanceId: string) =>
      queryOptions({
        queryKey: ["elevation", raceId, distanceId],
        staleTime: Number.POSITIVE_INFINITY,
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/races/{race_id}/distances/{distance_id}/elevation", {
              params: { path: { team_id: id, race_id: raceId, distance_id: distanceId } },
            }),
          ),
      }),
    season: (id: string, year: number) =>
      queryOptions({
        queryKey: ["season", id, year],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/season", {
              params: { path: { team_id: id }, query: { year } },
            }),
          ),
      }),
    seasonRace: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["season-race", id, raceId],
        queryFn: () => readSeasonRace(api, id, raceId),
      }),
    enrollments: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["enrollments", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/season/{race_id}/enrollments", race(id, raceId))),
      }),
    budget: (id: string, year: number) =>
      queryOptions({
        queryKey: ["budget", id, year],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/budget", {
              params: { path: { team_id: id }, query: { year } },
            }),
          ),
      }),
    votes: (id: string) =>
      queryOptions({
        queryKey: ["votes", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/votes", team(id))),
      }),
    ratings: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["ratings", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/ratings", race(id, raceId))),
      }),
    trips: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["trips", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/season/{race_id}/trips", race(id, raceId))),
      }),
    history: (id: string) =>
      queryOptions({
        queryKey: ["history", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/history", team(id))),
      }),
    presets: () =>
      queryOptions({
        queryKey: ["presets"],
        queryFn: () => ask(api.GET("/api/v1/scoring/presets")),
      }),
    ranking: (id: string) =>
      queryOptions({
        queryKey: ["ranking", id],
        queryFn: async (): Promise<Schemas["Ranking"]> => {
          const { items, first } = await allPages(async (cursor) => {
            const data = await ask(
              api.GET("/api/v1/teams/{team_id}/ranking", {
                params: { path: { team_id: id }, query: { cursor } },
              }),
            );
            return { items: data.items, next: data.next_cursor, whole: data };
          });
          return { ...first, items, next_cursor: null };
        },
      }),
    results: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["results", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/results", race(id, raceId))),
      }),
    wanted: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["wanted", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/season/{race_id}/wanted", race(id, raceId))),
      }),
    statistics: (id: string, year?: number) =>
      queryOptions({
        queryKey: ["statistics", id, year],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/statistics", {
              params: { path: { team_id: id }, query: year ? { year } : {} },
            }),
          ),
      }),
    notices: () =>
      queryOptions({
        queryKey: ["notices"],
        queryFn: () => ask(api.GET("/api/v1/me/notices")),
        refetchInterval: 120_000,
      }),
    channels: () =>
      queryOptions({
        queryKey: ["channels"],
        queryFn: () => ask(api.GET("/api/v1/me/notices/settings")),
      }),
    envelopes: () =>
      queryOptions({
        queryKey: ["envelopes"],
        queryFn: () => ask(api.GET("/api/v1/me/envelopes")),
      }),
    questions: () =>
      queryOptions({
        queryKey: ["questions"],
        queryFn: () => ask(api.GET("/api/v1/me/questions")),
      }),
    resultNames: () =>
      queryOptions({
        queryKey: ["result-names"],
        queryFn: () => ask(api.GET("/api/v1/me/result-names")),
      }),
  };
}

/** Read the place of a race in the season, or nothing when the team has not chosen it. */
async function readSeasonRace(
  api: Api,
  id: string,
  raceId: string,
): Promise<Schemas["SeasonRace"] | null> {
  try {
    return await ask(api.GET("/api/v1/teams/{team_id}/season/{race_id}", race(id, raceId)));
  } catch (error) {
    if (error instanceof Problem && error.status === 404) {
      return null;
    }
    throw error;
  }
}

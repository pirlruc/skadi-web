import { useQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import type { FieldName } from "../../crypto/vault.ts";
import { withContent, type OpenVault } from "../../vault/content.ts";
import { fieldLabel, FIELDS, filled } from "../../vault/fields.ts";
import { checkTeam, share, type Target, type TeamTrust } from "../../vault/share.ts";
import { useServices } from "../context.tsx";
import { Check } from "../parts/Form.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { useVault } from "./VaultProvider.tsx";

/** Read the key of a team and compare it with the accepted one. */
function useTeamTrust(open: OpenVault, teamId: string) {
  const { read } = useServices();
  const key = useQuery(read.teamKey(teamId));
  return useQuery({
    queryKey: ["trust", teamId, key.data?.version, key.data?.usable, open.content.trusted[teamId]],
    queryFn: () => checkTeam(open, teamId, key.data!),
    enabled: key.data !== undefined,
  });
}

/** Choose the fields to share. Fields without a value cannot be chosen. */
function FieldChoice({
  open,
  wanted,
  chosen,
  onChange,
}: {
  open: OpenVault;
  wanted: readonly FieldName[];
  chosen: ReadonlySet<FieldName>;
  onChange: (next: Set<FieldName>) => void;
}) {
  const known = new Set(filled(open.content.profile));
  const missing = wanted.filter((name) => !known.has(name));
  const toggle = (name: FieldName) => {
    const next = new Set(chosen);
    if (!next.delete(name)) {
      next.add(name);
    }
    onChange(next);
  };
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">O que queres partilhar</legend>
      <div className="grid sm:grid-cols-2">
        {FIELDS.filter(({ name }) => known.has(name)).map(({ name, label }) => (
          <Check
            key={name}
            label={label}
            checked={chosen.has(name)}
            onChange={() => toggle(name)}
          />
        ))}
      </div>
      {missing.length > 0 ? (
        <p className="text-sm text-soft">
          Falta no teu cofre: {missing.map(fieldLabel).join(", ")}.{" "}
          <Link to="/cofre" className="font-semibold text-link underline">
            Preencher
          </Link>
        </p>
      ) : null}
    </fieldset>
  );
}

/** The fingerprint of the team, and a question when it is not the known one. */
function TrustNotice({
  team,
  accepted,
  onAccept,
}: {
  team: TeamTrust;
  /** The fingerprint that the person confirmed. */
  accepted: string | null;
  onAccept: (print: string | null) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-soft">
        <KeyRound aria-hidden="true" className="size-4" />
        Impressão da chave da equipa:{" "}
        <code className="font-semibold text-ink">{team.fingerprint}</code>
      </p>
      {team.trust === "new" ? (
        <p className="text-xs text-soft">
          É a primeira vez que partilhas com esta equipa. Confirma este código com quem a
          administra, por exemplo ao telefone.
        </p>
      ) : null}
      {team.trust === "changed" ? (
        <Message tone="warn">
          <p className="font-semibold">A chave da equipa mudou desde a última partilha.</p>
          <p>
            É normal quando sai um administrador. Confirma o código novo com a equipa antes de
            continuares.
          </p>
          <Check
            label="Confirmei o código com a equipa"
            checked={accepted === team.fingerprint}
            onChange={(event) => onAccept(event.target.checked ? team.fingerprint : null)}
          />
        </Message>
      ) : null}
    </div>
  );
}

/** The choices before sharing, and the way to share. */
export function useShare(open: OpenVault, teamId: string, wanted: readonly FieldName[]) {
  const { api } = useServices();
  const { change } = useVault();
  const trust = useTeamTrust(open, teamId);
  const known = new Set(filled(open.content.profile));
  const [chosen, setChosen] = useState(() => new Set(wanted.filter((name) => known.has(name))));
  // The tick belongs to one fingerprint. A key that changes again needs a new one.
  const [accepted, setAccepted] = useState<string | null>(null);
  const team = trust.data ?? null;
  const ready =
    team !== null && chosen.size > 0 && (team.trust !== "changed" || accepted === team.fingerprint);

  const send = async (target: Omit<Target, "teamId" | "fields">) => {
    if (!team || !ready) {
      throw new Error("Escolhe pelo menos um campo e confirma a chave da equipa.");
    }
    await share(api, open, team, { ...target, teamId, fields: [...chosen] });
    if (team.trust !== "known") {
      await change((now) =>
        withContent(now, { trusted: { ...now.content.trusted, [teamId]: team.fingerprint } }),
      );
    }
  };

  const form = (
    <Loaded query={trust}>
      {(found) =>
        found ? (
          <div className="space-y-3">
            <FieldChoice open={open} wanted={wanted} chosen={chosen} onChange={setChosen} />
            <TrustNotice team={found} accepted={accepted} onAccept={setAccepted} />
          </div>
        ) : (
          <Message tone="warn">
            A equipa ainda não tem uma chave para receber dados. Pede a quem a administra para a
            criar, na página da equipa.
          </Message>
        )
      }
    </Loaded>
  );
  return { form, ready, send };
}

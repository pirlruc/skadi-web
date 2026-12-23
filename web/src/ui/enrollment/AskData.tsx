import { ask, type Schemas } from "../../api/client.ts";
import type { FieldName } from "../../crypto/vault.ts";
import { FIELDS, USUAL } from "../../vault/fields.ts";
import { useAction, useServices } from "../context.tsx";
import { Check, Form } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";

/** Ask some athletes for the data that a registration form needs. */
export function AskData({ rows }: { rows: readonly Schemas["EnrollmentView"][] }) {
  const { api } = useServices();
  const team = useTeam();
  const send = useAction((form: FormData) => {
    const body = {
      enrollment_ids: rows.map((row) => row.id),
      fields: form.getAll("field") as FieldName[],
    };
    return ask(
      api.POST("/api/v1/teams/{team_id}/envelopes/ask", {
        params: { path: { team_id: team.id } },
        body,
      }),
    );
  });
  if (rows.length === 0) {
    return null;
  }
  return (
    <Section
      title="Pedir dados"
      intro="Escolhe só o que o formulário da prova pede. Cada atleta decide se partilha, e tem 72 horas para responder."
    >
      {send.done ? <Message tone="good">Pedido enviado.</Message> : null}
      <Form
        onSubmit={send.act}
        submit={`Pedir a ${rows.map((row) => row.alias).join(", ")}`}
        busy={send.busy}
        error={send.error}
      >
        <fieldset className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="sr-only">Dados a pedir</legend>
          {FIELDS.map((field) => (
            <Check
              key={field.name}
              label={field.label}
              name="field"
              value={field.name}
              defaultChecked={USUAL.includes(field.name)}
            />
          ))}
        </fieldset>
      </Form>
    </Section>
  );
}

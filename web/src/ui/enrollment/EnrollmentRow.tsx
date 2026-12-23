import { ask, type Schemas } from "../../api/client.ts";
import { needsData, nextStates } from "../../enrollments.ts";
import { formatCents, formatDay, formatMoment } from "../../format.ts";
import { enrollmentStatus, options, PAYMENTS, statusTone } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, numeric, Select, value } from "../parts/Form.tsx";
import { Badge } from "../parts/Page.tsx";
import { useTeam } from "../session.tsx";

type Enrollment = Schemas["EnrollmentView"];
type Change = Schemas["EnrollmentChange"];

/** One enrollment: who, how much, and whether the data is there. */
export function EnrollmentRow({
  row,
  picked,
  onPick,
}: {
  row: Enrollment;
  picked: boolean;
  onPick: (on: boolean) => void;
}) {
  return (
    <li className="space-y-2 py-3">
      <label className="flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          checked={picked}
          onChange={(event) => onPick(event.target.checked)}
          className="mt-1 size-5 shrink-0 accent-(--accent)"
        />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
            {row.alias}
            <Badge tone={statusTone(row.status)}>{enrollmentStatus(row.status)}</Badge>
            {needsData(row) ? <DataBadge row={row} /> : null}
          </span>
          <span className="block text-sm text-soft">{summary(row)}</span>
          <Rise row={row} />
        </span>
      </label>
      <details className="pl-8">
        <summary className="min-h-11 py-2.5 text-sm font-semibold text-link">
          Alterar a inscrição de {row.alias}
        </summary>
        <ChangeForm
          key={JSON.stringify([
            row.status,
            row.payment,
            row.bib,
            row.actual_price_cents,
            row.team_share_cents,
          ])}
          row={row}
        />
      </details>
    </li>
  );
}

function summary(row: Enrollment): string {
  const price = formatCents(
    row.actual_price_cents ?? row.quoted_price_cents ?? row.today?.price_cents,
  );
  const parts = [
    row.distance_name,
    row.federated ? "federado" : "",
    `${price}, equipa ${formatCents(row.team_share_cents)}`,
    PAYMENTS[row.payment] ?? "",
    row.bib ? `dorsal ${row.bib}` : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

function DataBadge({ row }: { row: Enrollment }) {
  if (row.data === "ready") {
    return (
      <Badge tone="good">
        {row.data_until ? `Dados até ${formatMoment(row.data_until)}` : "Dados prontos"}
      </Badge>
    );
  }
  return row.data === "awaiting_approval" ? (
    <Badge tone="warn">À espera de resposta</Badge>
  ) : (
    <Badge>Sem dados</Badge>
  );
}

/** Warn before the price goes up. */
function Rise({ row }: { row: Enrollment }) {
  const today = row.today;
  const next = today?.next_price_cents;
  return today && next && next > today.price_cents && needsData(row) ? (
    <span className="block text-sm font-medium text-amber-ink">
      O preço sobe para {formatCents(next)} depois de {formatDay(today.ends_at)}.
    </span>
  ) : null;
}

const euros = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));

function cents(form: FormData, name: string): number | null {
  const amount = numeric(form, name);
  return amount === null ? null : Math.round(amount * 100);
}

function readChange(form: FormData, row: Enrollment): Change {
  const status = value(form, "status") as Schemas["Status"];
  const share = cents(form, "share");
  return {
    payment: value(form, "payment") as Schemas["Payment"],
    bib: value(form, "bib") || null,
    actual_price_cents: cents(form, "price"),
    // A share that nobody touched keeps following the rule of the race.
    ...(share === row.team_share_cents ? {} : { team_share_cents: share }),
    ...(status === row.status ? {} : { status }),
  };
}

function ChangeForm({ row }: { row: Enrollment }) {
  const { api } = useServices();
  const team = useTeam();
  const save = useAction((form: FormData) =>
    ask(
      api.PATCH("/api/v1/teams/{team_id}/enrollments/{enrollment_id}", {
        params: { path: { team_id: team.id, enrollment_id: row.id } },
        body: readChange(form, row),
      }),
    ),
  );
  return (
    <Form onSubmit={save.act} submit="Guardar" look="quiet" busy={save.busy} error={save.error}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Select
          label="Estado"
          name="status"
          defaultValue={row.status}
          options={nextStates(row.status)}
        />
        <Select
          label="Pagamento"
          name="payment"
          defaultValue={row.payment}
          options={options(PAYMENTS)}
        />
        <Input label="Dorsal" name="bib" maxLength={20} defaultValue={row.bib ?? ""} />
        <Input
          label="Preço pago (€)"
          name="price"
          type="number"
          step="0.01"
          min="0"
          defaultValue={euros(row.actual_price_cents)}
          help={
            row.quoted_price_cents === null
              ? undefined
              : `Previsto: ${formatCents(row.quoted_price_cents)}.`
          }
        />
        <Input
          label="Parte da equipa (€)"
          name="share"
          type="number"
          step="0.01"
          min="0"
          defaultValue={euros(row.team_share_cents)}
          help="Vazio: segue a regra da prova."
        />
      </div>
    </Form>
  );
}

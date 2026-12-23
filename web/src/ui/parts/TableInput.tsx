import { useState } from "react";

import { readTable } from "../../files.ts";
import { readCsv, type Table } from "../../tables.ts";
import { useAction } from "../context.tsx";
import { Form, Input, TextArea, value } from "./Form.tsx";

/** Read a table from a file or from pasted text. Nothing is sent. */
export function TableInput({
  accept,
  formats,
  onTable,
}: {
  accept: string;
  formats: string;
  onTable: (table: Table) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const read = useAction(async (form: FormData) => {
    const text = value(form, "text");
    if (!file && !text) {
      throw new Error("Escolhe um ficheiro ou cola uma tabela.");
    }
    return file ? readTable(file) : readCsv(text);
  }, onTable);
  return (
    <Form
      onSubmit={read.act}
      submit={read.busy ? "A ler…" : "Ler tabela"}
      busy={read.busy}
      error={read.error}
    >
      <Input
        label="Ficheiro"
        name="file"
        type="file"
        accept={accept}
        help={formats}
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
      />
      {file ? null : <TextArea label="Ou cola aqui a tabela" name="text" spellCheck={false} />}
    </Form>
  );
}

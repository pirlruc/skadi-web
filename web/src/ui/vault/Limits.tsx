import { Section } from "../parts/Page.tsx";

const LIMITS = [
  "Código do site que alguém altere. Quem controla o servidor pode servir uma versão deste site que lê o que escreves. O cofre não protege contra isso.",
  "Uma comparação feita sem cuidado. As impressões só valem se duas pessoas as lerem uma à outra, por voz ou em pessoa.",
  "Quem pertence a uma equipa. É o servidor que o decide. Um administrador novo só recebe a chave depois de o confirmares.",
  "Uma versão antiga do cofre que este dispositivo nunca guardou. Sem uma cópia local, não se nota que o servidor voltou atrás.",
  "Quem enviou uma cópia da chave da equipa. As cópias não levam a assinatura de quem as faz.",
  "Um dispositivo perdido e ainda aberto. Quem o tiver abre a chave da equipa até a chave ser trocada. Troca-a se um administrador perder um dispositivo ou sair.",
  "O relógio do dispositivo, que decide quando uma partilha acaba.",
  "Os metadados. O servidor sabe quem partilhou, com que equipa, para que prova e quando. Não sabe o que partilhaste.",
  "Versões antigas do site que o navegador ainda guarda. Atualiza a página para as trocar.",
];

/** What the vault does not prevent, so that nobody reads more protection into it than there is. */
export function Limits() {
  return (
    <Section
      title="O que isto não protege"
      intro="O cofre cifra os dados no teu dispositivo. Há coisas que a cifra não resolve:"
    >
      <ul className="list-disc space-y-1 pl-5 text-sm text-soft">
        {LIMITS.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </Section>
  );
}

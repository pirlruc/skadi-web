import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Outlet, Route, Routes } from "react-router";

import type { Api } from "../api/client.ts";
import { Account } from "./account/Account.tsx";
import { Invitation } from "./account/Invitation.tsx";
import { ForgotPassword, ResetPassword, Verify } from "./account/MailLinks.tsx";
import { SignIn } from "./account/SignIn.tsx";
import { SignUp } from "./account/SignUp.tsx";
import { ServicesProvider } from "./context.tsx";
import { LiveRegions } from "./parts/Live.tsx";
import { BudgetPage } from "./enrollment/BudgetPage.tsx";
import { EnrollmentsPage } from "./enrollment/EnrollmentsPage.tsx";
import { HistoryPage } from "./history/HistoryPage.tsx";
import { Home } from "./Home.tsx";
import { Frame, OpenFrame } from "./layout/Header.tsx";
import { NotFound } from "./layout/NotFound.tsx";
import { NoticesPage } from "./notices/NoticesPage.tsx";
import { EditRacePage, NewRacePage } from "./race/CustomRacePage.tsx";
import { RacePage } from "./race/RacePage.tsx";
import { ResultsPage } from "./results/ResultsPage.tsx";
import { DiscoverPage } from "./scoring/DiscoverPage.tsx";
import { ScoringPage } from "./scoring/ScoringPage.tsx";
import { SeasonPage } from "./season/SeasonPage.tsx";
import { InTeam, SignedIn } from "./session.tsx";
import { StatisticsPage } from "./statistics/StatisticsPage.tsx";
import { TeamPage } from "./team/TeamPage.tsx";
import { AccessLog } from "./vault/AccessLog.tsx";
import { Shares } from "./vault/Shares.tsx";
import { VaultFrame, VaultPage } from "./vault/VaultPage.tsx";
import { VaultProvider } from "./vault/VaultProvider.tsx";

/** Every page and its address. Mails and calendar feeds link to some of them. */
export function App({ api, client }: { api: Api; client: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <ServicesProvider api={api}>
        <LiveRegions>
          <a
            href="#content"
            className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3"
          >
            Saltar para o conteúdo
          </a>
          <Routes>
            <Route element={<OpenFrame />}>
              <Route path="/entrar" element={<SignIn />} />
              <Route path="/criar-conta" element={<SignUp />} />
              <Route path="/confirmar" element={<Verify />} />
              <Route path="/recuperar" element={<ForgotPassword />} />
              <Route path="/nova-palavra-passe" element={<ResetPassword />} />
              <Route path="/convite" element={<Invitation />} />
            </Route>
            <Route element={<SignedIn />}>
              <Route
                element={
                  <VaultProvider>
                    <Outlet />
                  </VaultProvider>
                }
              >
                <Route element={<Frame />}>
                  <Route path="/" element={<Home />} />
                  <Route path="/conta" element={<Account />} />
                  <Route path="/cofre" element={<VaultFrame />}>
                    <Route index element={<VaultPage />} />
                    <Route path="partilhas" element={<Shares />} />
                    <Route path="registo" element={<AccessLog />} />
                  </Route>
                  <Route path="/avisos" element={<NoticesPage />} />
                  <Route path="/equipas/:team" element={<InTeam />}>
                    <Route index element={<SeasonPage />} />
                    <Route path="descobrir" element={<DiscoverPage />} />
                    <Route path="estatisticas" element={<StatisticsPage />} />
                    <Route path="membros" element={<TeamPage />} />
                    <Route path="provas/:race" element={<RacePage />} />
                    <Route path="provas/:race/resultados" element={<ResultsPage />} />
                  </Route>
                  <Route path="/equipas/:team" element={<InTeam admins />}>
                    <Route path="pontuacao" element={<ScoringPage />} />
                    <Route path="orcamento" element={<BudgetPage />} />
                    <Route path="historico" element={<HistoryPage />} />
                    <Route path="provas/nova" element={<NewRacePage />} />
                    <Route path="provas/:race/editar" element={<EditRacePage />} />
                    <Route path="provas/:race/inscricoes" element={<EnrollmentsPage />} />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </LiveRegions>
      </ServicesProvider>
    </QueryClientProvider>
  );
}

/** The top bar, and the bar of the team. */

import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CalendarDays,
  ChartNoAxesColumn,
  CircleUser,
  Compass,
  Lock,
  LockOpen,
  MountainSnow,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";

import { useServices } from "../context.tsx";
import { useRouteFocus } from "../parts/Live.tsx";
import { useMaybeTeam, useMe } from "../session.tsx";
import { useVault } from "../vault/VaultProvider.tsx";
import { Crash } from "./Crash.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

const ICON =
  "relative inline-flex size-11 items-center justify-center rounded-lg text-soft hover:bg-strong hover:text-ink aria-[current=page]:bg-strong aria-[current=page]:text-accent";

function Brand() {
  return (
    <Link
      to="/"
      className="flex min-h-11 items-center gap-2 text-lg font-bold tracking-tight text-ink"
    >
      <MountainSnow aria-hidden="true" className="size-6 text-accent" />
      Skadi
    </Link>
  );
}

function TeamSwitch() {
  const me = useMe();
  const team = useMaybeTeam();
  const navigate = useNavigate();
  if (!team || me.teams.length < 2) {
    return team ? (
      <span className="hidden truncate text-sm font-medium text-soft sm:block">{team.name}</span>
    ) : null;
  }
  return (
    <select
      aria-label="Equipa"
      value={team.id}
      onChange={(event) => void navigate(`/equipas/${event.target.value}`)}
      className="min-h-11 max-w-40 min-w-0 truncate rounded-lg border border-line bg-surface px-2 text-sm font-medium text-ink"
    >
      {me.teams.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </select>
  );
}

function NoticeLink() {
  const { read } = useServices();
  const unread = useQuery(read.notices()).data?.unread ?? 0;
  return (
    <NavLink
      to="/avisos"
      aria-label={unread ? `Avisos, ${unread} por ler` : "Avisos"}
      className={ICON}
    >
      <Bell aria-hidden="true" className="size-5" />
      {unread ? (
        <span
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-danger px-1 text-center text-[0.65rem] font-bold text-on-danger"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </NavLink>
  );
}

function VaultLink() {
  const open = useVault().status === "open";
  const Icon = open ? LockOpen : Lock;
  return (
    <NavLink to="/cofre" aria-label={open ? "Cofre, aberto" : "Cofre, fechado"} className={ICON}>
      <Icon aria-hidden="true" className="size-5" />
    </NavLink>
  );
}

const PLACES: readonly { path: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { path: "", label: "Época", icon: CalendarDays, end: true },
  { path: "/descobrir", label: "Descobrir", icon: Compass },
  { path: "/estatisticas", label: "Estatísticas", icon: ChartNoAxesColumn },
  { path: "/membros", label: "Equipa", icon: Users },
];

function TeamBar() {
  const team = useMaybeTeam();
  if (!team) {
    return null;
  }
  return (
    <nav
      aria-label="Equipa"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:static md:border-t-0 md:pb-0"
    >
      <ul className="mx-auto grid max-w-6xl grid-cols-4 md:flex md:gap-1 md:px-4">
        {PLACES.map(({ path, label, icon: Icon, end }) => (
          <li key={label}>
            <NavLink
              to={`/equipas/${team.id}${path}`}
              end={end}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 border-accent text-xs font-medium text-soft hover:text-ink aria-[current=page]:text-accent md:min-h-11 md:flex-row md:gap-2 md:border-b-2 md:border-transparent md:px-3 md:text-sm md:aria-[current=page]:border-accent"
            >
              <Icon aria-hidden="true" className="size-5 md:size-4" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The frame of every page for somebody who signed in. */
export function Frame() {
  const { pathname } = useLocation();
  useRouteFocus();
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4">
          <Brand />
          <div className="ml-2 min-w-0 flex-1">
            <TeamSwitch />
          </div>
          <NoticeLink />
          <VaultLink />
          <NavLink to="/conta" aria-label="Conta" className={ICON}>
            <CircleUser aria-hidden="true" className="size-5" />
          </NavLink>
          <ThemeToggle />
        </div>
        <TeamBar key={pathname.split("/")[2]} />
      </header>
      <Crash address={pathname}>
        <Outlet />
      </Crash>
    </>
  );
}

/** The frame of the pages before signing in. */
export function OpenFrame() {
  const { pathname } = useLocation();
  useRouteFocus();
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4">
          <Brand />
          <ThemeToggle />
        </div>
      </header>
      <Crash address={pathname}>
        <Outlet />
      </Crash>
    </>
  );
}

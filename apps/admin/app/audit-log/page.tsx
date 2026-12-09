import {
  filterDate,
  filterOneOf,
  filterText,
  istDayRange,
  formatIstDateTime,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import type { Prisma } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import {
  AdminFilterBar,
  AdminPager,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  FilterCount,
  FilterDates,
  FilterSearch,
  FilterSelect,
  PageHeader,
} from "../_components/ui";

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{
    entityType?: string;
    entityId?: string;
    staff?: string;
    action?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  await requirePageSession("auditLog:view");
  const params = await searchParams;
  const page = parsePage(params.page);

  const [staffList, types] = await Promise.all([
    prisma.staffUser.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
    prisma.auditLog.groupBy({
      by: ["entityType"],
      orderBy: { entityType: "asc" },
    }),
  ]);
  const entityType = filterOneOf(
    params.entityType,
    types.map((t) => t.entityType),
  );
  // "system" is changes nobody on staff made (checkout, webhooks, signups).
  const staff = filterOneOf(params.staff, [
    "system",
    ...staffList.map((s) => s.id),
  ]);
  const entityId = filterText(params.entityId, 64);
  const action = filterText(params.action, 80);
  const from = filterDate(params.from);
  const to = filterDate(params.to);
  const when = istDayRange(from, to);
  const active = Boolean(entityType || staff || entityId || action || when);

  const where: Prisma.AuditLogWhereInput = {
    ...(entityType ? { entityType } : {}),
    ...(entityId ? { entityId } : {}),
    ...(action ? { action: { contains: action, mode: "insensitive" } } : {}),
    ...(staff === "system"
      ? { staffUserId: null }
      : staff
        ? { staffUserId: staff }
        : {}),
    ...(when ? { createdAt: when } : {}),
  };
  const [fetched, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { staffUser: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    active ? prisma.auditLog.count({ where }) : Promise.resolve(0),
  ]);
  const { rows: logs, hasNext } = trimPage(fetched);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Audit log"
        description="A record of who changed what, and when."
      />

      <AdminFilterBar pathname="/audit-log" keep={{ entityId }} active={active}>
        <FilterSelect
          label="Who"
          name="staff"
          allLabel="Anyone"
          defaultValue={staff}
          options={[
            { value: "system", label: "System (no staff member)" },
            ...staffList.map((s) => ({
              value: s.id,
              label: s.name ?? s.email,
            })),
          ]}
        />
        <FilterSelect
          label="What was changed"
          name="entityType"
          allLabel="Anything"
          defaultValue={entityType}
          options={types.map((t) => ({
            value: t.entityType,
            label: t.entityType,
          }))}
        />
        <FilterSearch
          label="Action contains"
          name="action"
          defaultValue={action}
          placeholder="e.g. approve"
        />
        <FilterDates label="Changed" from={from} to={to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="changes" /> : null}

      {logs.length === 0 ? (
        <p className="text-onwei-blue/70">No matching activity.</p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>When</AdminTableHeaderCell>
            <AdminTableHeaderCell>Who</AdminTableHeaderCell>
            <AdminTableHeaderCell>Action</AdminTableHeaderCell>
            <AdminTableHeaderCell>On</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {logs.map((log) => (
              <AdminTableRow key={log.id}>
                <AdminTableCell>
                  {formatIstDateTime(log.createdAt)}
                </AdminTableCell>
                <AdminTableCell>
                  {log.staffUser?.name ?? "System"}
                </AdminTableCell>
                <AdminTableCell className="font-mono">
                  {log.action}
                </AdminTableCell>
                <AdminTableCell>
                  {log.entityType}{" "}
                  <span className="font-mono text-xs text-onwei-blue/60">
                    ({log.entityId})
                  </span>
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/audit-log"
        page={page}
        hasNext={hasNext}
        params={{ entityType, entityId, staff, action, from, to }}
      />
    </main>
  );
}

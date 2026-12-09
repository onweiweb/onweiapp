import Link from "next/link";
import { filterOneOf, filterText } from "@onwei/core";
import { prisma } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import {
  AdminBadge,
  AdminFilterBar,
  FilterCount,
  FilterSearch,
  FilterSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  LinkButton,
  PageHeader,
} from "../_components/ui";

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requirePageSession("staffUser:create");
  const params = await searchParams;
  const query = filterText(params.q);
  const status = filterOneOf(params.status, ["active", "off"]);
  const active = Boolean(query || status);

  const staffUsers = await prisma.staffUser.findMany({
    where: {
      ...(status ? { isActive: status === "active" } : {}),
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: { roles: { include: { role: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Staff"
        description="Team members who can sign in to this admin."
        actions={
          <>
            <LinkButton href="/staff/new">Add staff</LinkButton>
          </>
        }
      />

      <AdminFilterBar pathname="/staff" active={active}>
        <FilterSearch label="Name or email" defaultValue={query} />
        <FilterSelect
          label="Status"
          name="status"
          allLabel="Everyone"
          defaultValue={status}
          options={[
            { value: "active", label: "Active" },
            { value: "off", label: "Deactivated" },
          ]}
        />
      </AdminFilterBar>
      {active ? (
        <FilterCount total={staffUsers.length} noun="staff members" />
      ) : null}

      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>Name</AdminTableHeaderCell>
          <AdminTableHeaderCell>Email</AdminTableHeaderCell>
          <AdminTableHeaderCell>Status</AdminTableHeaderCell>
          <AdminTableHeaderCell>Roles</AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {staffUsers.map((staffUser) => (
            <AdminTableRow key={staffUser.id}>
              <AdminTableCell>
                <Link
                  href={`/staff/${staffUser.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {staffUser.name}
                </Link>
              </AdminTableCell>
              <AdminTableCell>{staffUser.email}</AdminTableCell>
              <AdminTableCell>
                <AdminBadge tone={staffUser.isActive ? "success" : "problem"}>
                  {staffUser.isActive ? "Active" : "Deactivated"}
                </AdminBadge>
              </AdminTableCell>
              <AdminTableCell>
                {staffUser.roles.length === 0
                  ? "-"
                  : staffUser.roles.map((r) => r.role.name).join(", ")}
              </AdminTableCell>
            </AdminTableRow>
          ))}
        </tbody>
      </AdminTable>
    </main>
  );
}

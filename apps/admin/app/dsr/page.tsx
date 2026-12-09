import Link from "next/link";
import { filterOneOf, formatIstDate } from "@onwei/core";
import { prisma, type DsrStatus, type DsrType } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import { DSR_STATUS_LABELS, DSR_TYPE_LABELS } from "../_lib/complianceLabels";
import { DsrStatusForm } from "../_components/DsrStatusForm";
import {
  AdminBadge,
  AdminFilterBar,
  FilterSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  dsrStatusTone,
  PageHeader,
} from "../_components/ui";

export default async function DsrPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; type?: string }>;
}) {
  await requirePageSession("dsr:view");
  const params = await searchParams;
  // Open requests by default; "all" shows finished ones too.
  const status = filterOneOf(params.status, [
    "all",
    ...(Object.keys(DSR_STATUS_LABELS) as DsrStatus[]),
  ]);
  const type = filterOneOf(
    params.type,
    Object.keys(DSR_TYPE_LABELS) as DsrType[],
  );
  const active = Boolean(status || type);

  const requests = await prisma.dataSubjectRequest.findMany({
    where: {
      ...(status === "all"
        ? {}
        : status
          ? { status }
          : { status: { in: ["RECEIVED", "IN_PROGRESS"] } }),
      ...(type ? { type } : {}),
    },
    include: { customer: true },
    orderBy: { requestedAt: "asc" },
  });

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Data requests"
        description="Requests from customers to see, fix or delete their personal data."
      />

      <AdminFilterBar pathname="/dsr" active={active}>
        <FilterSelect
          label="Status"
          name="status"
          allLabel="Still open"
          defaultValue={status}
          options={[
            { value: "all", label: "All, including finished" },
            ...Object.entries(DSR_STATUS_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
        />
        <FilterSelect
          label="Request"
          name="type"
          allLabel="Any request"
          defaultValue={type}
          options={Object.entries(DSR_TYPE_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
      </AdminFilterBar>

      {requests.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active
            ? "No requests match these filters."
            : "Nothing open, new requests will show up here."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Customer</AdminTableHeaderCell>
            <AdminTableHeaderCell>Request</AdminTableHeaderCell>
            <AdminTableHeaderCell>Requested</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            <AdminTableHeaderCell>Action</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {requests.map((request) => (
              <AdminTableRow key={request.id}>
                <AdminTableCell>
                  <Link
                    href={`/customers/${request.customerId}`}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {request.customer.name ??
                      request.customer.email ??
                      "Customer"}
                  </Link>
                </AdminTableCell>
                <AdminTableCell>{DSR_TYPE_LABELS[request.type]}</AdminTableCell>
                <AdminTableCell>
                  {formatIstDate(request.requestedAt)}
                </AdminTableCell>
                <AdminTableCell>
                  <AdminBadge tone={dsrStatusTone(request.status)}>
                    {DSR_STATUS_LABELS[request.status]}
                  </AdminBadge>
                </AdminTableCell>
                <AdminTableCell>
                  <DsrStatusForm
                    requestId={request.id}
                    currentStatus={request.status}
                  />
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
    </main>
  );
}

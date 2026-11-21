"use client";
import { DataTable } from "../../../../src/ui/DataTable";
import { RecordOwnershipCell } from "../../../../src/ui/RecordOwnershipCell";
import "../../../../src/styles/record-ownership.css";
import { fetchAllPages } from "../../../../src/ui/fetch-all-pages";
import { useTablePageSize } from "../../../../src/ui/useTablePageSize";
import { useAgencyBranchesAndEmployees } from "../../../../src/ui/useAgencyBranchesAndEmployees";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ViewRecordLink } from "../../../../src/ui/RecordPage";
import {
  getCustomers,
  type CustomerRecord,
} from "../../../../src/features/auth/services/api-client";
import { PageHeader } from "../../../../src/ui/PageHeader";
import { SectionHeader } from "../../../../src/ui/SectionHeader";
import "../../../../src/styles/experience.css";
import { Plus } from "lucide-react";
import { useAuth } from "../../../../src/features/auth/components/AuthProvider";

export default function CustomersPage() {
  const pageSize = useTablePageSize();
  const { user } = useAuth();
  const { branches, employees } = useAgencyBranchesAndEmployees();
  const [sort, setSort] = useState<{ id: string; direction: "asc" | "desc" }>({
    id: "name",
    direction: "asc",
  });
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CustomerRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getCustomers({
        search,
        page,
        limit: pageSize,
        sortBy: sort.id,
        sortDirection: sort.direction,
        branch: branchFilter || undefined,
        employee: employeeFilter || undefined,
      });
      setRows(result.data);
      setTotal(result.meta.total);
      setPages(result.meta.totalPages);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load customers",
      );
    } finally {
      setLoading(false);
    }
  }, [search, page, pageSize, sort, branchFilter, employeeFilter]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);
  return (
    <>
      <PageHeader
        eyebrow="CUSTOMERS"
        title="Customers"
        description="Manage customer contacts, enquiries and booking history."
      />
      <SectionHeader
        eyebrow="CUSTOMERS"
        title="All customers"
        description="Customer contacts, enquiries and passengers from your bookings."
      />
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      <DataTable
        mobileCards
        compactCards
        className="ownership-table customer-ownership-table"
        title="Customers"
        exportRows={(scope) => fetchAllPages((nextPage) => getCustomers({
          page: nextPage, limit: 50, search: scope === "filtered" ? search : "",
          sortBy: sort.id, sortDirection: sort.direction,
          branch: scope === "filtered" ? branchFilter || undefined : undefined,
          employee: scope === "filtered" ? employeeFilter || undefined : undefined,
        }))}
        data={rows}
        rowKey={(customer) => customer.id}
        loading={loading}
        toolbarActions={
          user?.agencyId && user.permissions.includes("booking:create") ? (
            <Link
              className="button button-primary"
              href="/dashboard/customers/new"
            >
              <Plus size={16} aria-hidden="true" /> Add customer
            </Link>
          ) : undefined
        }
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, phone or email"
        filters={[
          {
            id: "branch",
            label: "Branch",
            allLabel: "All branches",
            value: branchFilter,
            onChange: (val) => {
              setBranchFilter(val);
              setPage(1);
            },
            options: branches.map((b) => ({ value: b.name, label: b.name })),
          },
          {
            id: "employee",
            label: "Employee name",
            allLabel: "All employees",
            value: employeeFilter,
            onChange: (val) => {
              setEmployeeFilter(val);
              setPage(1);
            },
            options: employees.map((e) => ({ value: e.name, label: e.name })),
          },
        ]}
        pagination={{
          page,
          pageSize,
          total,
          totalPages: pages,
          onPageChange: setPage,
        }}
        columns={[
          {
            id: "name",
            header: "Customer",
            sortValue: (customer) =>
              `${customer.firstName} ${customer.lastName}`,
            render: (customer) => (
              <div className="customer-contact-cell">
                <Link
                  className="text-link customer-contact-name"
                  href={`/dashboard/customers/${encodeURIComponent(customer.id)}`}
                >
                  {customer.firstName} {customer.lastName}
                </Link>
                <span>{customer.email ?? "No email"}</span>
                <span>{customer.phone || "No phone"}</span>
              </div>
            ),
          },
          {
            id: "bookings",
            header: "Bookings",
            render: (customer) => customer.bookings,
          },
          {
            id: "leadSource",
            header: "Lead source",
            render: (customer) =>
              (customer.leadSource ?? "BOOKING")
                .replaceAll("_", " ")
                .toLowerCase(),
          },
          { id: "ownership", header: "Branch · added by", exportValue: (customer) => `${customer.branchName ?? "Agency-wide"} · ${customer.addedBy ?? "Unknown"}`, render: (customer) => <RecordOwnershipCell branchNames={customer.branchName ? [customer.branchName] : undefined} agencyWide addedBy={customer.addedBy} /> },
          {
            id: "actions",
            header: "Actions",
            render: (customer) => (
              <ViewRecordLink
                href={`/dashboard/customers/${encodeURIComponent(customer.id)}`}
              />
            ),
          },
          {
            id: "latest",
            header: "Latest booking",
            sortValue: (customer) => customer.latestBooking?.createdAt ?? "",
            render: (customer) =>
              customer.latestBooking ? (
                <>
                  <Link
                    className="text-link"
                    href={`/dashboard/bookings/${encodeURIComponent(customer.latestBooking.pnr)}`}
                  >
                    {customer.latestBooking.pnr}
                  </Link>
                  <br />
                  <small>{customer.latestBooking.route}</small>
                </>
              ) : (
                "—"
              ),
          },
        ]}
      />
    </>
  );
}

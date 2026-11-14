"use client";

import { DataTable } from "../../ui/DataTable";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/transport.css";
import { cn } from "../../lib/utils";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bus, Plus } from "lucide-react";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getOperators,
  restoreTransportRecord,
  type Operator,
} from "../auth/services/api-client";

export function OperatorsPage() {
  const t = useTranslations();
  const { user } = useAuth();
  const [operators, setOperators] = useState<Operator[]>([]);
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const canCreate = user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows: Operator[] = [];
        let page = 1;
        let totalPages = 1;
        do {
          const result = await getOperators({ page: String(page), visibility });
          rows.push(...result.data);
          totalPages = result.meta.totalPages;
          page++;
        } while (page <= totalPages && active);
        if (active) {
          setOperators(rows);
          setError("");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : t("Unable to load operators"));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [user?.role, user?.agencyId, t, visibility]);

  return (
    <>
      <PageHeader
        eyebrow="FLEET"
        title="Operators"
        description="Manage the companies or owners responsible for your buses."
      />
      <Card className={cn("operators-toolbar")}>
        <SectionHeader
          eyebrow={<Translate text="FLEET PARTNERS" />}
          title={<Translate text="Operator directory" />}
          description={<Translate text="Add an operator here, then assign them to one or more buses." />}
          action={<div className="operator-directory-actions">{canCreate && <Link className="button button-primary" href="/dashboard/operators/add"><Plus size={16} /> <Translate text="Add operator" /></Link>}<Link className={cn("button button-secondary")} href="/dashboard/operators/buses"><Bus size={15} /> <Translate text="Manage buses" /></Link></div>}
        />
      </Card>
      {error && <div className={cn("state-message state-error")} role="alert">{error}</div>}
      <DataTable
        mobileCards
        title="Operators"
        deletionResource={(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:delete")) && visibility === "active" ? "operators" : undefined}
        onBulkDeleteComplete={() => window.location.reload()}
        data={operators}
        rowKey={(operator) => operator.id}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search operators"
        searchText={(operator) => operator.name}
        filters={[{ id: "visibility", label: "Records", value: visibility, onChange: setVisibility,
          options: [{ value: "active", label: "Active records" }, { value: "deleted", label: "Deleted records" }, { value: "all", label: "All records" }] }]}
        columns={[
          {
            id: "name",
            header: "Operator",
            render: (operator) => operator.deletedAt ? <strong>{operator.name}</strong> : <Link className="text-link" href={`/dashboard/operators/${operator.id}`}><strong>{operator.name}</strong></Link>,
          },
          { id: "fleet", header: "Buses", render: (operator) => operator._count?.buses ?? 0 },
          { id: "active", header: "Active vehicles", render: (operator) => operator.activeVehicles ?? 0 },
          { id: "seats", header: "Total seats", render: (operator) => operator.totalSeats ?? 0 },
          { id: "actions", header: "Actions", render: (operator) => operator.deletedAt && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:delete")) ? <RestoreRecordButton deletedAt={operator.deletedAt} purgeAt={operator.purgeAt} onRestore={async()=>{await restoreTransportRecord("operators",operator.id);setOperators(rows=>rows.filter(row=>row.id!==operator.id));}} /> : null },
        ]}
      />
      {!loading && !operators.length && !error && (
        <Card className="operator-empty-state">
          <h2><Translate text="No operators added yet" /></h2>
          <p><Translate text="Add an operator before assigning buses to them." /></p>
          {canCreate && <Link className="button button-primary" href="/dashboard/operators/add"><Plus size={16} /> <Translate text="Add operator" /></Link>}
        </Card>
      )}
    </>
  );
}

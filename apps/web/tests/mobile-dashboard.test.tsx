import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AuthUser } from "../src/features/auth/types";
import {
  getWorkspaceNavigation,
  isWorkspaceNavActive,
  mobilePrimaryPaths,
} from "../src/ui/workspace-navigation";
import { mobileRowCells } from "../src/ui/mobile-record-fields";
import { DataTable } from "../src/ui/DataTable";

function user(role: string, permissions: string[]): AuthUser {
  return {
    id: "test",
    email: "test@example.invalid",
    firstName: "Alex",
    lastName: "Shah",
    role,
    permissions,
    agencyId: "agency",
    branchId: "branch",
    onboardingCompleted: true,
  };
}
const paths = (account: AuthUser) =>
  getWorkspaceNavigation(account).flatMap((group) =>
    group.items.map((item) => item.path),
  );

describe("mobile workspace navigation", () => {
  test("primary destinations retain their order without promoting secondary pages", () => {
    const permitted = paths(user("AGENT", ["booking:read", "bus:read"]));
    expect(
      mobilePrimaryPaths.filter((path) => permitted.includes(path)),
    ).toEqual(["/dashboard/home", "/dashboard/bookings"]);
    expect(permitted).toContain("/dashboard/buses");
    expect(permitted).not.toContain("/dashboard/finance");
    expect(permitted).not.toContain("/dashboard/branches");
    expect(permitted).not.toContain("/dashboard/activity");
  });

  test("branch activity exception and owner-only branches match the existing role rules", () => {
    const branch = getWorkspaceNavigation(
      user("BRANCH_ADMIN", ["branch:read"]),
    ).flatMap((group) => group.items);
    expect(
      branch.find((item) => item.path === "/dashboard/activity")?.label,
    ).toBe("Branch activity");
    expect(branch.some((item) => item.path === "/dashboard/branches")).toBe(
      false,
    );
    expect(paths(user("AGENCY_ADMIN", ["branch:read"]))).toContain(
      "/dashboard/branches",
    );
    expect(paths(user("SUPER_ADMIN", []))).toContain("/dashboard/superadmin");
  });

  test.each([
    ["/dashboard/bookings/PNR/edit", "/dashboard/bookings"],
    ["/dashboard/cancellations/id", "/dashboard/bookings"],
    ["/dashboard/finance/ledger/id", "/dashboard/finance"],
    ["/dashboard/trips/id/edit", "/dashboard/trips"],
    ["/dashboard/stops/id", "/dashboard/routes"],
    ["/dashboard/agents/id", "/dashboard/team"],
    ["/dashboard/privacy", "/dashboard/extra"],
  ])("nested route %s activates %s", (pathname, path) => {
    expect(isWorkspaceNavActive(pathname, path)).toBe(true);
    expect(isWorkspaceNavActive(pathname, "/dashboard/home")).toBe(false);
  });

  test("route matching respects path segment boundaries", () => {
    expect(
      isWorkspaceNavActive("/dashboard/bookings-other", "/dashboard/bookings"),
    ).toBe(false);
  });
});

describe("responsive record presentation", () => {
  test("legacy row conversion preserves linked identifiers and action handlers through fragments", () => {
    let clicked = false;
    const cells = mobileRowCells(
      <tr>
        {null}
        <>
          <td>
            <a href="/dashboard/bookings/PNR">PNR</a>
          </td>
          <td>Confirmed</td>
        </>
        <td>
          <button
            onClick={() => {
              clicked = true;
            }}
          >
            Download
          </button>
        </td>
      </tr>,
    );
    expect(cells).toHaveLength(3);
    expect(renderToStaticMarkup(<div>{cells[0]}</div>)).toContain(
      'href="/dashboard/bookings/PNR"',
    );
    const action = cells[2] as React.ReactElement<{ onClick: () => void }>;
    action.props.onClick();
    expect(clicked).toBe(true);
    expect(renderToStaticMarkup(<div>{cells}</div>)).not.toContain("<td");
  });

  test("server rendering keeps a stable table snapshot even when phone cards are enabled", () => {
    const html = renderToStaticMarkup(
      <DataTable
        mobileCards
        title="Records"
        data={[{ id: "one" }]}
        rowKey={(row) => row.id}
        columns={[{ id: "id", header: "ID", render: (row) => row.id }]}
      />,
    );
    expect(html).toContain("<table>");
    expect(html).toContain("one");
    expect(html).not.toContain('class="mobile-record-list"');
  });

  test("record visibility shares the filter row and toolbar actions stay with download", () => {
    const html = renderToStaticMarkup(
      <DataTable
        title="Trips"
        data={[{ id: "one" }]}
        rowKey={(row) => row.id}
        columns={[{ id: "id", header: "ID", render: (row) => row.id }]}
        filters={[{
          id: "visibility",
          label: "Records",
          value: "active",
          options: [
            { value: "active", label: "Active records" },
            { value: "deleted", label: "Deleted records" },
          ],
        }]}
        toolbarActions={<button type="button">Drafts</button>}
      />,
    );
    const filterRow = html.match(/<div class="data-table-filters">([\s\S]*?)<\/div>/)?.[1] ?? "";
    const toolbarEnd = html.match(/<div class="data-table-toolbar-end">([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? "";
    expect(filterRow).toContain("Active records");
    expect(toolbarEnd).toContain("Drafts");
    expect(toolbarEnd).toContain("Download data");
    expect(html).not.toContain('class="data-table-record-view"');
    expect(html).not.toContain('class="data-table-applied"');
  });

  test("table header places filters in the first row, sorting with Sort by and Order by below it, and selection actions on the right without a 3rd bulk row", () => {
    const html = renderToStaticMarkup(
      <DataTable
        title="Customers"
        data={[{ id: "1", name: "John Doe" }]}
        rowKey={(row) => row.id}
        columns={[{ id: "name", header: "Customer", render: (row) => row.name }]}
        filters={[
          {
            id: "branch",
            label: "Branch",
            allLabel: "All branches",
            value: "",
            options: [{ value: "b1", label: "Main Branch" }],
          },
        ]}
      />,
    );
    expect(html).toContain('<div class="data-table-filters">');
    expect(html).toContain("All branches");
    expect(html).toContain('<div class="data-table-sorting">');
    expect(html).toContain("Sort by");
    expect(html).toContain("Order by");
    expect(html).toContain('<div class="data-table-sorting-right">');
    expect(html).toContain("Download selected");
    expect(html).toContain("Clear selection");
    expect(html).toContain("selected");
    expect(html).not.toContain("data-table-bulk-row");
  });
});

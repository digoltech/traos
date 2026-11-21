import { expect, mock, test } from "bun:test";

mock.module("../src/config/prisma.js", () => ({
  prisma: {
    auditLog: {
      findMany: async () => [
        { entityId: "trip-1", branchId: "branch-a", actor: { firstName: "Meera", lastName: "Patel" } },
        { entityId: "trip-1", actor: { firstName: "Later", lastName: "Editor" } },
      ],
    },
    branch: {
      findMany: async () => [
        { id: "branch-a", name: "Ahmedabad" },
        { id: "branch-b", name: "Rajkot" },
      ],
    },
    user: {
      findMany: async () => [
        { id: "agent-1", firstName: "Meera", lastName: "Patel" },
        { id: "agent-2", firstName: "Rahil", lastName: "Vahora" },
      ],
    },
  },
}));

const { recordAttribution, actorAndBranchNames } = await import("../src/services/record-attribution.service.js");

test("shows every assigned branch and the original creator", async () => {
  const [trip] = await recordAttribution("Trip", [
    { id: "trip-1", branchId: "branch-a", branchIds: ["branch-a", "branch-b"] },
  ]);
  expect(trip.branchNames).toEqual(["Ahmedabad", "Rajkot"]);
  expect(trip.addedBy).toBe("Meera Patel");
});

test("shows the branch that added an operator", async () => {
  const [operator] = await recordAttribution("Operator", [{ id: "trip-1" }]);
  expect(operator.branchNames).toEqual(["Ahmedabad"]);
  expect(operator.addedBy).toBe("Meera Patel");
});

test("resolves finance actors and the booking branch", async () => {
  const names = await actorAndBranchNames(["agent-1", "agent-2"], ["branch-a"]);
  expect(names.actors.get("agent-1")).toBe("Meera Patel");
  expect(names.branches.get("branch-a")).toBe("Ahmedabad");
});

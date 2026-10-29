import { describe, expect, test } from "bun:test";
import { itineraryDays, moveStopToDay } from "../src/features/transport/itinerary-preview";

describe("ordered tour schedule preview", () => {
  test("preserves sequence when entries have no day or date", () => {
    const entries = [{kind:"STOP",place:"Jaipur"},{kind:"HOTEL",title:"Lake hotel"}];
    expect(itineraryDays("", "", entries).map(row=>row.stops[0].place || row.stops[0].title)).toEqual(["Jaipur","Lake hotel"]);
  });
  test("keeps optional day and date metadata for multiple entries on a day", () => {
    const entries = [{kind:"ACTIVITY",dayNumber:2,visitDate:"2026-10-27",title:"Fort"},{kind:"MEAL",dayNumber:2,visitDate:"2026-10-27",title:"Lunch"}];
    expect(itineraryDays("", "", entries).map(row=>[row.day,row.date])).toEqual([[2,"2026-10-27"],[2,"2026-10-27"]]);
  });
  test("moves an entry to a selected day without losing its time or details", () => {
    const moved=moveStopToDay({kind:"HOTEL",arrivalTime:"2026-10-26T12:00",departureTime:"2026-10-27T09:00",notes:"Overnight"},"2026-10-26T08:00",3);
    expect(moved).toMatchObject({dayNumber:3,visitDate:"2026-10-28",arrivalTime:"2026-10-28T12:00",departureTime:"2026-10-28T09:00",notes:"Overnight"});
  });
});

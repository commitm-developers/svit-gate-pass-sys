import { describe, it, expect, vi } from "vitest";
import {
  buildCurrentlyOutList,
  buildDashboardSummary,
  buildGatePassExportFilter,
  formatGatePassCsvRow,
  getStudentStats,
} from "../../src/modules/dashboard/dashboard.service.js";
import * as uploadService from "../../src/services/upload.service.js";

const GRACE_MS = 30 * 60 * 1000;
// Fixed midday IST so IST calendar buckets are deterministic anywhere.
const NOW = new Date("2026-01-15T12:00:00+05:30");
const ist = (iso) => new Date(iso);

function makePass(overrides = {}) {
  return {
    _id: "pass-1",
    passNumber: "GP-2601-0001",
    status: "GENERATED",
    purpose: "Home visit",
    validFrom: ist("2026-01-15T09:00:00+05:30"),
    expectedReturnAt: ist("2026-01-15T18:00:00+05:30"),
    validTo: ist("2026-01-15T18:30:00+05:30"),
    actualOutAt: null,
    actualInAt: null,
    outAt: null,
    returnedAt: null,
    createdAt: ist("2026-01-15T09:00:00+05:30"),
    ...overrides,
  };
}

describe("getStudentStats", () => {
  it("returns zeroed totals and empty-length series for no passes", () => {
    const stats = getStudentStats({ passes: [], now: NOW, graceMs: GRACE_MS });

    expect(stats.totals).toEqual({ allTime: 0, thisWeek: 0, thisMonth: 0, lateReturns: 0 });
    expect(stats.weeklySeries).toHaveLength(7);
    expect(stats.monthlySeries).toHaveLength(30);
    expect(stats.weeklySeries.every((d) => d.count === 0)).toBe(true);
    expect(stats.timeline).toEqual([]);
  });

  it("counts rolling 7/30-day IST windows and daily series by created date", () => {
    const today = makePass({ passNumber: "GP-2601-0006" });
    const onTimeReturned = makePass({
      _id: "pass-5",
      passNumber: "GP-2601-0005",
      status: "RETURNED",
      expectedReturnAt: ist("2026-01-12T10:00:00+05:30"),
      outAt: ist("2026-01-12T09:00:00+05:30"),
      returnedAt: ist("2026-01-12T10:29:00+05:30"),
      createdAt: ist("2026-01-12T09:00:00+05:30"),
    });
    const lateReturned = makePass({
      _id: "pass-4",
      passNumber: "GP-2601-0004",
      status: "RETURNED",
      expectedReturnAt: ist("2026-01-10T10:00:00+05:30"),
      outAt: ist("2026-01-10T09:00:00+05:30"),
      returnedAt: ist("2026-01-10T10:31:00+05:30"),
      createdAt: ist("2026-01-10T09:00:00+05:30"),
    });
    const weekBoundary = makePass({
      _id: "pass-3",
      passNumber: "GP-2601-0003",
      createdAt: ist("2026-01-09T00:00:00+05:30"),
    });
    const beforeWeek = makePass({
      _id: "pass-2",
      passNumber: "GP-2601-0002",
      createdAt: ist("2026-01-08T23:00:00+05:30"),
    });
    const old = makePass({
      _id: "pass-1",
      passNumber: "GP-2601-0001",
      createdAt: ist("2025-12-01T09:00:00+05:30"),
    });

    const passes = [today, onTimeReturned, lateReturned, weekBoundary, beforeWeek, old];
    const stats = getStudentStats({ passes, now: NOW, graceMs: GRACE_MS });

    expect(stats.totals).toEqual({ allTime: 6, thisWeek: 4, thisMonth: 5, lateReturns: 1 });

    expect(stats.weeklySeries[0]).toEqual({ date: "2026-01-09", count: 1 });
    expect(stats.weeklySeries.at(-1)).toEqual({ date: "2026-01-15", count: 1 });
    expect(stats.weeklySeries.find((d) => d.date === "2026-01-10")?.count).toBe(1);
    expect(stats.weeklySeries.find((d) => d.date === "2026-01-08")).toBeUndefined();

    expect(stats.monthlySeries[0].date).toBe("2025-12-17");
    expect(stats.monthlySeries.at(-1).date).toBe("2026-01-15");
    expect(stats.monthlySeries.reduce((sum, d) => sum + d.count, 0)).toBe(5);
  });

  it("treats exactly expected+grace as not late and 1ms past as late", () => {
    const expectedReturnAt = ist("2026-01-10T10:00:00+05:30");
    const base = {
      status: "RETURNED",
      expectedReturnAt,
      actualInAt: new Date(expectedReturnAt.getTime() + GRACE_MS),
      createdAt: ist("2026-01-10T09:00:00+05:30"),
    };

    const onBoundary = getStudentStats({ passes: [makePass(base)], now: NOW, graceMs: GRACE_MS });
    expect(onBoundary.totals.lateReturns).toBe(0);

    const justLate = getStudentStats({
      passes: [
        makePass({
          ...base,
          actualInAt: new Date(expectedReturnAt.getTime() + GRACE_MS + 1),
        }),
      ],
      now: NOW,
      graceMs: GRACE_MS,
    });
    expect(justLate.totals.lateReturns).toBe(1);
  });

  it("builds timeline entries with planned/actual times, falling back actualInAt to returnedAt", () => {
    const returned = makePass({
      passNumber: "GP-2601-0007",
      status: "RETURNED",
      outAt: ist("2026-01-12T09:00:00+05:30"),
      returnedAt: ist("2026-01-12T10:29:00+05:30"),
    });

    const stats = getStudentStats({ passes: [returned], now: NOW, graceMs: GRACE_MS });
    const [entry] = stats.timeline;

    expect(entry).toMatchObject({
      id: "pass-1",
      passNumber: "GP-2601-0007",
      status: "RETURNED",
      purpose: "Home visit",
    });
    expect(entry.actualOutAt.getTime()).toBe(ist("2026-01-12T09:00:00+05:30").getTime());
    expect(entry.actualInAt.getTime()).toBe(ist("2026-01-12T10:29:00+05:30").getTime());
    expect(entry.plannedInAt.getTime()).toBe(ist("2026-01-15T18:00:00+05:30").getTime());
  });
});

describe("buildDashboardSummary", () => {
  // NOW is Thu 2026-01-15 midday IST; the calendar week starts Mon 2026-01-12.
  const summaryPass = (createdAt, status = "GENERATED") => ({ status, createdAt: ist(createdAt) });

  it("counts calendar today/week/month/year periods by IST boundaries", () => {
    const passes = [
      summaryPass("2026-01-15T10:00:00+05:30"),
      summaryPass("2026-01-12T00:00:00+05:30"),
      summaryPass("2026-01-11T23:00:00+05:30"),
      summaryPass("2026-01-01T00:00:00+05:30"),
      summaryPass("2025-12-31T23:00:00+05:30"),
      summaryPass("2026-01-15T09:00:00+05:30", "OUT"),
      summaryPass("2025-06-01T09:00:00+05:30", "OVERDUE"),
    ];

    const summary = buildDashboardSummary({ strength: 100, passes, now: NOW });

    expect(summary.periods).toEqual({ today: 2, thisWeek: 3, thisMonth: 5, thisYear: 5 });
    expect(summary.currentlyOut).toBe(2);
    expect(summary.strength).toBe(100);
    expect(summary.present).toBe(98);
  });

  it("clamps present at zero when more students are out than the strength", () => {
    const passes = [
      summaryPass("2026-01-15T09:00:00+05:30", "OUT"),
      summaryPass("2026-01-15T09:30:00+05:30", "OVERDUE"),
    ];

    const summary = buildDashboardSummary({ strength: 1, passes, now: NOW });

    expect(summary.currentlyOut).toBe(2);
    expect(summary.present).toBe(0);
  });

  it("returns zeroed periods for no passes", () => {
    const summary = buildDashboardSummary({ strength: 0, passes: [], now: NOW });

    expect(summary).toMatchObject({
      strength: 0,
      present: 0,
      currentlyOut: 0,
      periods: { today: 0, thisWeek: 0, thisMonth: 0, thisYear: 0 },
    });
  });
});

describe("buildCurrentlyOutList", () => {
  const outPass = (overrides = {}) => ({
    _id: "pass-out",
    student: "student-1",
    passNumber: "GP-2601-0001",
    purpose: "Home visit",
    status: "OUT",
    validFrom: ist("2026-01-15T09:00:00+05:30"),
    expectedReturnAt: ist("2026-01-16T10:00:00+05:30"),
    validTo: ist("2026-01-16T10:30:00+05:30"),
    actualOutAt: ist("2026-01-15T09:05:00+05:30"),
    outAt: null,
    createdAt: ist("2026-01-15T08:00:00+05:30"),
    ...overrides,
  });

  it("sorts OVERDUE first, then by earliest expected return", () => {
    const usersById = new Map([["student-1", { name: "Aarav Patel", username: "aarav" }]]);
    const passes = [
      outPass({ _id: "out-late", passNumber: "GP-4" }),
      outPass({
        _id: "overdue-newer",
        passNumber: "GP-2",
        status: "OVERDUE",
        expectedReturnAt: ist("2026-01-14T10:00:00+05:30"),
      }),
      outPass({
        _id: "out-earlier",
        passNumber: "GP-3",
        expectedReturnAt: ist("2026-01-15T18:00:00+05:30"),
      }),
      outPass({
        _id: "overdue-older",
        passNumber: "GP-1",
        status: "OVERDUE",
        expectedReturnAt: ist("2026-01-12T10:00:00+05:30"),
      }),
    ];

    const list = buildCurrentlyOutList({ passes, usersById });

    expect(list.students.map((s) => s.passNumber)).toEqual(["GP-1", "GP-2", "GP-3", "GP-4"]);
    expect(list).toMatchObject({ count: 4, overdueCount: 2, outCount: 2 });
  });

  it("includes photo, room, destination and times, with profile fallbacks when missing", () => {
    const usersById = new Map([["student-1", { name: "Aarav Patel", username: "aarav" }]]);
    const profilesByUser = new Map([
      [
        "student-1",
        {
          fullName: "Aarav Patel",
          enrollmentNumber: "22CS001",
          hostelBlock: "Boys Hostel A",
          roomNumber: "214",
          livePhoto: { url: "https://example.com/photo.jpg", publicId: "photo-1" },
        },
      ],
    ]);
    const withProfile = outPass();
    const withoutProfile = outPass({
      _id: "pass-2",
      student: "student-2",
      passNumber: "GP-2601-0002",
      expectedReturnAt: ist("2026-01-17T10:00:00+05:30"),
    });

    const signSpy = vi
      .spyOn(uploadService, "getSignedFileUrl")
      .mockReturnValue("https://signed.example/fresh-photo.jpg");

    try {
      const list = buildCurrentlyOutList({
        passes: [withProfile, withoutProfile],
        usersById,
        profilesByUser,
      });
      const [first, second] = list.students;

      expect(signSpy).toHaveBeenCalledWith("photo-1", { resourceType: "image", format: "jpg" });
      expect(first).toMatchObject({
        passNumber: "GP-2601-0001",
        status: "OUT",
        studentName: "Aarav Patel",
        username: "aarav",
        enrollmentNo: "22CS001",
        photoUrl: "https://signed.example/fresh-photo.jpg",
        hostelBlock: "Boys Hostel A",
        roomNumber: "214",
        destination: "Home visit",
        purpose: "Home visit",
      });
      expect(first.actualOutAt.getTime()).toBe(ist("2026-01-15T09:05:00+05:30").getTime());
      expect(first.expectedReturnAt.getTime()).toBe(ist("2026-01-16T10:00:00+05:30").getTime());

      expect(second).toMatchObject({
        studentId: "student-2",
        studentName: "",
        photoUrl: "",
        hostelBlock: "",
        roomNumber: "",
      });
    } finally {
      signSpy.mockRestore();
    }
  });

  it("returns an empty list for no passes", () => {
    expect(buildCurrentlyOutList({ passes: [] })).toEqual({
      count: 0,
      overdueCount: 0,
      outCount: 0,
      students: [],
    });
  });
});

describe("buildGatePassExportFilter", () => {
  it("returns an empty filter when no params are given", () => {
    expect(buildGatePassExportFilter({})).toEqual({});
    expect(buildGatePassExportFilter()).toEqual({});
  });

  it("builds an IST-inclusive date range on createdAt and normalizes status", () => {
    const filter = buildGatePassExportFilter({
      from: "2026-01-10",
      to: "2026-01-12",
      status: "out",
    });

    expect(filter.status).toBe("OUT");
    expect(filter.createdAt.$gte.toISOString()).toBe("2026-01-09T18:30:00.000Z");
    expect(filter.createdAt.$lt.toISOString()).toBe("2026-01-12T18:30:00.000Z");
  });

  it("supports one-sided ranges", () => {
    expect(buildGatePassExportFilter({ from: "2026-01-10" }).createdAt.$lt).toBeUndefined();
    expect(buildGatePassExportFilter({ to: "2026-01-10" }).createdAt.$gte).toBeUndefined();
  });

  it("rejects invalid dates, reversed ranges and unknown statuses", () => {
    expect(() => buildGatePassExportFilter({ from: "10-01-2026" })).toThrow(/YYYY-MM-DD/);
    expect(() => buildGatePassExportFilter({ to: "2026-02-30" })).toThrow(/not a real date/);
    expect(() => buildGatePassExportFilter({ from: "2026-01-12", to: "2026-01-10" })).toThrow(
      /on or before/,
    );
    expect(() => buildGatePassExportFilter({ status: "BOGUS" })).toThrow(/status must be one of/);
  });
});

describe("formatGatePassCsvRow", () => {
  it("escapes commas, quotes and newlines and renders dates/nulls", () => {
    const row = formatGatePassCsvRow({
      passNumber: "GP-2601-0001",
      student: "student-1",
      purpose: 'Home, "urgent"\nvisit',
      status: "OUT",
      validFrom: ist("2026-01-15T09:00:00+05:30"),
      expectedReturnAt: ist("2026-01-15T18:00:00+05:30"),
      validTo: null,
      actualOutAt: ist("2026-01-15T09:05:00+05:30"),
      outAt: null,
      returnedAt: null,
      createdAt: ist("2026-01-15T08:00:00+05:30"),
    });

    expect(row).toContain('"Home, ""urgent""\nvisit"');
    expect(row).toContain("2026-01-15T03:30:00.000Z");
    expect(row.startsWith("GP-2601-0001,student-1,")).toBe(true);
    expect(row).not.toContain("undefined");
  });

  it("neutralizes spreadsheet formula injection prefixes", () => {
    const formulas = ["=1+1", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1)", "\t=1", "\r=1"];
    for (const payload of formulas) {
      const row = formatGatePassCsvRow({
        passNumber: "GP-2601-0002",
        student: "student-1",
        purpose: payload,
        status: "OUT",
      });
      const purposeCell = row.split(",")[2];
      expect(purposeCell.startsWith("'") || purposeCell.startsWith("\"'")).toBe(true);
    }
  });
});

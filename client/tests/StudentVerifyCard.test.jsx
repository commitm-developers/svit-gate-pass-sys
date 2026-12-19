import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import StudentVerifyCard from "../src/features/scanner/components/StudentVerifyCard.jsx";

const BASE_RESULT = {
  pass: {
    id: "pass-1",
    passNumber: "GP-2601-0001",
    purpose: "Home visit",
    status: "GENERATED",
    validFrom: "2026-01-15T04:30:00.000Z",
    expectedReturnAt: "2026-01-15T10:30:00.000Z",
  },
  student: {
    id: "student-1",
    studentId: "student-1",
    name: "Aarav Patel",
    photoUrl: "https://example.com/photo.jpg",
    roomNo: "214",
    hostelName: "Boys Hostel A",
    enrollmentNo: "22CS001",
    branch: "Computer Science",
  },
  status: "GENERATED",
  reason: "Home visit",
  destination: "Home visit",
  allowedAction: "exit",
};

describe("StudentVerifyCard", () => {
  it("shows large photo and key details, with only the Done button for exit", () => {
    const onExit = vi.fn();
    const onEntry = vi.fn();

    render(<StudentVerifyCard result={BASE_RESULT} onExit={onExit} onEntry={onEntry} />);

    expect(screen.getByAltText(/aarav patel photo/i)).toHaveAttribute(
      "src",
      "https://example.com/photo.jpg",
    );
    expect(screen.getByText(/GP-2601-0001/)).toBeInTheDocument();
    expect(screen.getByText(/22CS001/)).toBeInTheDocument();
    expect(screen.getByText(/boys hostel a/i)).toBeInTheDocument();
    expect(screen.getByText(/214/)).toBeInTheDocument();
    expect(screen.getByText(/home visit/i)).toBeInTheDocument();

    const doneButton = screen.getByRole("button", { name: "Done" });
    expect(screen.queryByRole("button", { name: /student in/i })).not.toBeInTheDocument();

    fireEvent.click(doneButton);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onEntry).not.toHaveBeenCalled();
  });

  it("shows only the Student In button for entry", () => {
    const onExit = vi.fn();
    const onEntry = vi.fn();

    render(
      <StudentVerifyCard
        result={{ ...BASE_RESULT, status: "OUT", allowedAction: "entry" }}
        onExit={onExit}
        onEntry={onEntry}
      />,
    );

    const entryButton = screen.getByRole("button", { name: /student in/i });
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();

    fireEvent.click(entryButton);
    expect(onEntry).toHaveBeenCalledTimes(1);
    expect(onExit).not.toHaveBeenCalled();
  });

  it("shows no action button when allowedAction is null (journey complete)", () => {
    render(
      <StudentVerifyCard
        result={{ ...BASE_RESULT, status: "RETURNED", allowedAction: null }}
        onExit={vi.fn()}
        onEntry={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /student in/i })).not.toBeInTheDocument();
  });

  it("disables the action button while a confirmation is in flight", () => {
    render(<StudentVerifyCard result={BASE_RESULT} onExit={vi.fn()} isConfirming />);

    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
  });

  it("falls back to initials when there is no photo", () => {
    render(
      <StudentVerifyCard
        result={{
          ...BASE_RESULT,
          student: { ...BASE_RESULT.student, photoUrl: "" },
        }}
        onExit={vi.fn()}
      />,
    );

    expect(screen.queryByAltText(/aarav patel photo/i)).not.toBeInTheDocument();
    expect(screen.getByText("AP")).toBeInTheDocument();
  });

  it("falls back to initials when the photo fails to load", () => {
    render(<StudentVerifyCard result={BASE_RESULT} onExit={vi.fn()} />);

    const img = screen.getByAltText(/aarav patel photo/i);
    fireEvent.error(img);

    expect(screen.queryByAltText(/aarav patel photo/i)).not.toBeInTheDocument();
    expect(screen.getByText("AP")).toBeInTheDocument();
  });
});

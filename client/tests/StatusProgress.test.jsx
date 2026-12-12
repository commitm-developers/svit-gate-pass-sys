import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PassCard from "../src/features/gatepass/components/PassCard.jsx";
import StatusProgress, {
  getStatusProgress,
} from "../src/features/gatepass/components/StatusProgress.jsx";
import StudentVerifyCard from "../src/features/scanner/components/StudentVerifyCard.jsx";
import { PASS_STATUS } from "../src/constants/passStatus.js";

function renderedSteps(container) {
  return [...container.querySelectorAll("ol.steps > li")];
}

describe("getStatusProgress", () => {
  it("maps the linear lifecycle stages", () => {
    expect(getStatusProgress(PASS_STATUS.GENERATED)).toMatchObject({
      currentIndex: 0,
      special: null,
      currentLabel: "Generated",
    });
    expect(getStatusProgress(PASS_STATUS.OUT)).toMatchObject({
      currentIndex: 1,
      special: null,
      currentLabel: "Out",
    });
    expect(getStatusProgress(PASS_STATUS.RETURNED)).toMatchObject({
      currentIndex: 2,
      special: null,
      currentLabel: "Returned",
    });
  });

  it("maps special states outside the linear progression", () => {
    expect(getStatusProgress(PASS_STATUS.OVERDUE)).toMatchObject({
      currentIndex: 1,
      special: { value: PASS_STATUS.OVERDUE, label: "Overdue" },
    });
    expect(getStatusProgress(PASS_STATUS.EXPIRED)).toMatchObject({
      currentIndex: -1,
      special: { value: PASS_STATUS.EXPIRED, label: "Expired" },
    });
    expect(getStatusProgress(PASS_STATUS.CANCELLED)).toMatchObject({
      currentIndex: -1,
      special: { value: PASS_STATUS.CANCELLED, label: "Cancelled" },
    });
  });

  it("tolerates lowercase input and reports unknown statuses honestly", () => {
    expect(getStatusProgress("out").currentIndex).toBe(1);
    expect(getStatusProgress("pending").special.label).toBe("Unknown status: PENDING");
    expect(getStatusProgress(undefined).special.label).toBe("Status unknown");
  });
});

describe("StatusProgress", () => {
  it("marks only Generated as current for a GENERATED pass", () => {
    const { container } = render(<StatusProgress status={PASS_STATUS.GENERATED} />);

    const steps = renderedSteps(container);
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveAttribute("aria-current", "step");
    expect(steps[0]).toHaveClass("step-active");
    expect(steps[1]).not.toHaveAttribute("aria-current");
    expect(screen.getByLabelText(/gate pass status: generated/i)).toBeInTheDocument();
  });

  it("marks Out as current, with earlier steps active", () => {
    const { container } = render(<StatusProgress status={PASS_STATUS.OUT} />);

    const steps = renderedSteps(container);
    expect(steps[0]).toHaveClass("step-active");
    expect(steps[1]).toHaveAttribute("aria-current", "step");
    expect(steps[2]).not.toHaveClass("step-active");
  });

  it("marks Returned as current with all steps active", () => {
    const { container } = render(<StatusProgress status={PASS_STATUS.RETURNED} />);

    const steps = renderedSteps(container);
    expect(steps[2]).toHaveAttribute("aria-current", "step");
    steps.forEach((step) => expect(step).toHaveClass("step-active"));
  });

  it("shows the Overdue special state on the Out stage", () => {
    const { container } = render(<StatusProgress status={PASS_STATUS.OVERDUE} />);

    const steps = renderedSteps(container);
    expect(steps[1]).toHaveAttribute("aria-current", "step");
    expect(steps[1]).toHaveClass("step-overdue");
    expect(screen.getByRole("status")).toHaveTextContent(/overdue/i);
  });

  it("shows Expired and Cancelled without marking any stage current", () => {
    for (const [status, label] of [
      [PASS_STATUS.EXPIRED, /expired/i],
      [PASS_STATUS.CANCELLED, /cancelled/i],
    ]) {
      const { container, unmount } = render(<StatusProgress status={status} />);

      expect(container.querySelector("[aria-current]")).toBeNull();
      expect(screen.getByRole("status")).toHaveTextContent(label);
      unmount();
    }
  });

  it("shows an honest note for unknown statuses instead of a fake stage", () => {
    const { container } = render(<StatusProgress status="pending" />);

    expect(container.querySelector("[aria-current]")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(/unknown status: pending/i);
  });
});

describe("StatusProgress usage", () => {
  it("appears on the student pass card with the pass purpose", () => {
    render(
      <PassCard
        pass={{
          purpose: "Home visit",
          status: PASS_STATUS.OUT,
          createdAt: new Date().toISOString(),
        }}
      />,
    );

    expect(screen.getByText(/home visit/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/gate pass status: out/i)).toBeInTheDocument();
  });

  it("appears on the security verification card, including Overdue", () => {
    render(
      <StudentVerifyCard
        result={{ status: PASS_STATUS.OVERDUE, student: { name: "Aarav Patel" } }}
      />,
    );

    expect(screen.getByText(/aarav patel/i)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/overdue/i);
  });
});

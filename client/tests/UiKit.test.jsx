import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Button from "../src/components/ui/Button.jsx";
import Input from "../src/components/ui/Input.jsx";
import Skeleton from "../src/components/ui/Skeleton.jsx";
import StatusBadge from "../src/components/ui/StatusBadge.jsx";
import Table from "../src/components/ui/Table.jsx";
import { PASS_STATUS } from "../src/constants/passStatus.js";

describe("UI Kit", () => {
  it("renders Button variants including danger and success", () => {
    const { rerender } = render(<Button variant="danger">Delete</Button>);
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("button-danger");

    rerender(<Button variant="success">Approve</Button>);
    expect(screen.getByRole("button", { name: "Approve" })).toHaveClass("button-success");
  });

  it("renders Input with helperText and error icon state", () => {
    const { rerender } = render(<Input label="Email" helperText="Use college email" />);
    expect(screen.getByText("Use college email")).toHaveClass("field-helper");

    rerender(<Input label="Email" error="Invalid email" helperText="Use college email" />);
    expect(screen.getByText("Invalid email")).toBeInTheDocument();
    expect(screen.queryByText("Use college email")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });

  it("renders StatusBadge with dot and text for all six statuses", () => {
    for (const status of Object.values(PASS_STATUS)) {
      const { container, unmount } = render(<StatusBadge status={status} />);
      const badge = container.querySelector(`.status-${status.toLowerCase()}`);
      expect(badge).toBeInTheDocument();
      expect(badge.querySelector(".status-badge-dot")).toHaveAttribute("aria-hidden", "true");
      unmount();
    }
  });

  it("renders Table cells with data-label attributes for mobile card layout", () => {
    render(
      <Table
        headers={["Student", "Status"]}
        rows={[["Asha", <StatusBadge key="s" status={PASS_STATUS.OUT} />]]}
      />,
    );
    const cells = screen.getAllByRole("cell");
    expect(cells[0]).toHaveAttribute("data-label", "Student");
    expect(cells[1]).toHaveAttribute("data-label", "Status");
  });

  it("toggles password visibility for type='password' inputs", () => {
    render(<Input label="Password" type="password" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");

    const toggle = screen.getByRole("button", { name: /show characters/i });
    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: /hide characters/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: /hide characters/i }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("renders Skeleton single and multiple items", () => {
    const { container, rerender } = render(<Skeleton variant="card" />);
    expect(container.querySelectorAll(".skeleton")).toHaveLength(1);

    rerender(<Skeleton count={3} />);
    expect(container.querySelectorAll(".skeleton")).toHaveLength(3);
  });
});

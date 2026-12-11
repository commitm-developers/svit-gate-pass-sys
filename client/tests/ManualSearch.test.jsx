import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ManualSearch from "../src/features/scanner/components/ManualSearch.jsx";

describe("ManualSearch", () => {
  it("submits the trimmed query", () => {
    const onSearch = vi.fn();
    render(<ManualSearch onSearch={onSearch} />);

    fireEvent.change(screen.getByLabelText(/pass number or student username/i), {
      target: { value: "  GP-2601-0001  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(onSearch).toHaveBeenCalledWith("GP-2601-0001");
  });

  it("does not submit a blank query", () => {
    const onSearch = vi.fn();
    render(<ManualSearch onSearch={onSearch} />);

    fireEvent.change(screen.getByLabelText(/pass number or student username/i), {
      target: { value: "   " },
    });
    const form = screen.getByRole("button", { name: "Search" }).closest("form");
    fireEvent.submit(form);

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("disables the button while a search is in flight", () => {
    render(<ManualSearch onSearch={vi.fn()} isSearching />);

    expect(screen.getByRole("button", { name: /searching/i })).toBeDisabled();
  });
});

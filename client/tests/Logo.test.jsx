import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Logo from "../src/components/ui/Logo.jsx";

describe("Logo", () => {
  it("renders with default full alt text", () => {
    render(<Logo />);
    const img = screen.getByRole("img", { name: "SGPS - SVIT Gate Pass System" });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", expect.stringContaining("SGPS-logo.svg"));
  });

  it("renders with empty alt text when decorative is true", () => {
    const { container } = render(<Logo decorative />);
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("alt", "");
  });

  it("uses mark source when variant is mark", () => {
    render(<Logo variant="mark" />);
    const img = screen.getByRole("img", { name: "SGPS - SVIT Gate Pass System" });
    expect(img).toHaveAttribute("src", expect.stringContaining("SGPS-icon.svg"));
  });

  it("sets explicit width and height for every full size", () => {
    const expected = [
      { size: "sm", height: "48", width: String(Math.round(48 * (1600 / 533))) },
      { size: "md", height: "64", width: String(Math.round(64 * (1600 / 533))) },
      { size: "lg", height: "96", width: String(Math.round(96 * (1600 / 533))) },
    ];

    for (const item of expected) {
      const { unmount } = render(<Logo variant="full" size={item.size} />);
      const img = screen.getByRole("img", { name: "SGPS - SVIT Gate Pass System" });
      expect(img).toHaveAttribute("height", item.height);
      expect(img).toHaveAttribute("width", item.width);
      unmount();
    }
  });

  it("sets explicit width and height for every mark size", () => {
    const expected = [
      { size: "sm", dim: "28" },
      { size: "md", dim: "36" },
      { size: "lg", dim: "64" },
    ];

    for (const item of expected) {
      const { unmount } = render(<Logo variant="mark" size={item.size} />);
      const img = screen.getByRole("img", { name: "SGPS - SVIT Gate Pass System" });
      expect(img).toHaveAttribute("height", item.dim);
      expect(img).toHaveAttribute("width", item.dim);
      unmount();
    }
  });

  it("wraps the image in a #ffffff rounded-xl container when surface is light", () => {
    const { container } = render(<Logo variant="mark" surface="light" className="custom-logo" />);
    const wrapper = container.querySelector(".logo-surface-light");
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toHaveClass("rounded-xl", "custom-logo");
    expect(wrapper).toHaveStyle({ backgroundColor: "rgb(255, 255, 255)" });
    expect(wrapper.querySelector("img")).toBeInTheDocument();
  });
});

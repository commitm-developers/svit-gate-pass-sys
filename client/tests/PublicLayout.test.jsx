import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import PublicLayout from "../src/components/layout/PublicLayout.jsx";

describe("PublicLayout", () => {
  it("renders child routes inside the public-shell container", () => {
    const router = createMemoryRouter(
      [
        {
          element: <PublicLayout />,
          children: [
            {
              path: "/login",
              element: <div>Login Page Content</div>,
            },
          ],
        },
      ],
      { initialEntries: ["/login"] },
    );

    render(<RouterProvider router={router} />);

    const layout = screen.getByTestId("public-layout");
    expect(layout).toBeInTheDocument();
    expect(layout).toHaveClass("public-shell");
    expect(screen.getByText("Login Page Content")).toBeInTheDocument();
  });
});

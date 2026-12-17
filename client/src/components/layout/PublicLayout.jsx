import { Outlet } from "react-router-dom";

/**
 * Public route wrapper on the soft pastel gradient background.
 */
export default function PublicLayout() {
  return (
    <div className="public-shell" data-testid="public-layout">
      <Outlet />
    </div>
  );
}

import { useState } from "react";
import { Outlet } from "react-router-dom";
import Navbar from "./Navbar.jsx";
import Sidebar from "./Sidebar.jsx";

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="app-shell">
      <Navbar onMenuClick={() => setMenuOpen((open) => !open)} />
      <div className="app-body">
        {menuOpen && (
          <div className="sidebar-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />
        )}
        <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
        <main className="main-content">
          <div className="main-content-inner">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

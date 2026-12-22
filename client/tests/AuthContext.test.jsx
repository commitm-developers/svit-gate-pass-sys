import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/features/auth/AuthContext.jsx";
import * as authApi from "../src/features/auth/api.js";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";

vi.mock("../src/features/auth/api.js", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
}));

const SESSION_USER = { id: "user-1", email: "student@svit.edu.in", role: "student" };

function Probe() {
  const { user, isLoading, signIn, signUp, logout } = useAuth();

  return (
    <div>
      {isLoading ? <span>loading session</span> : null}
      <span>{user ? user.email : "anonymous"}</span>
      <button
        type="button"
        onClick={() => signIn({ email: "student@svit.edu.in", password: "Password123" })}
      >
        sign in
      </button>
      <button
        type="button"
        onClick={() =>
          signUp({
            name: "Aarav Patel",
            username: "aarav_01",
            email: "student@svit.edu.in",
            password: "Password123",
          })
        }
      >
        sign up
      </button>
      <button type="button" onClick={logout}>
        sign out
      </button>
    </div>
  );
}

describe("AuthProvider session handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("restores the session from GET /auth/me on load", async () => {
    authApi.me.mockResolvedValue({ user: SESSION_USER });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText(SESSION_USER.email)).toBeInTheDocument();
    expect(screen.queryByText("loading session")).not.toBeInTheDocument();
    expect(authApi.me).toHaveBeenCalledTimes(1);
  });

  it("shows anonymous (not a redirect loop) when there is no session", async () => {
    authApi.me.mockRejectedValue({
      response: { status: 401, data: { error: { message: "Authentication required" } } },
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText("anonymous")).toBeInTheDocument();
    expect(screen.queryByText("loading session")).not.toBeInTheDocument();
  });

  it("sign-in sets the user from the login response without storing tokens", async () => {
    authApi.me.mockRejectedValue(new Error("no session"));
    authApi.login.mockResolvedValue({ user: SESSION_USER });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText("anonymous");

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText(SESSION_USER.email)).toBeInTheDocument();
    expect(authApi.login).toHaveBeenCalledWith({
      email: "student@svit.edu.in",
      password: "Password123",
    });
    expect(localStorage.getItem("svit.accessToken")).toBeNull();
    expect(localStorage.getItem("svit.user")).toBeNull();
  });

  it("logout calls the API and clears the user even when the request fails", async () => {
    authApi.me.mockResolvedValue({ user: SESSION_USER });
    authApi.logout.mockRejectedValue(new Error("network down"));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText(SESSION_USER.email);

    fireEvent.click(screen.getByRole("button", { name: /sign out/i }));

    await waitFor(() => expect(screen.getByText("anonymous")).toBeInTheDocument());
    expect(authApi.logout).toHaveBeenCalledTimes(1);
  });

  it("clears the user when an API call reports the session expired", async () => {
    authApi.me.mockResolvedValue({ user: SESSION_USER });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText(SESSION_USER.email);

    await act(async () => {
      window.dispatchEvent(new Event("auth:expired"));
    });

    expect(screen.getByText("anonymous")).toBeInTheDocument();
  });

  it("sign-up sets the user from the register response without storing tokens", async () => {
    authApi.me.mockRejectedValue(new Error("no session"));
    authApi.register.mockResolvedValue({ user: SESSION_USER });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText("anonymous");

    fireEvent.click(screen.getByRole("button", { name: /sign up/i }));

    expect(await screen.findByText(SESSION_USER.email)).toBeInTheDocument();
    expect(authApi.register).toHaveBeenCalledWith({
      name: "Aarav Patel",
      username: "aarav_01",
      email: "student@svit.edu.in",
      password: "Password123",
    });
    expect(localStorage.getItem("svit.accessToken")).toBeNull();
    expect(localStorage.getItem("svit.user")).toBeNull();
  });

  it("does not let a stale initial /auth/me rejection clear a newly registered session", async () => {
    let rejectMe;
    authApi.me.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectMe = reject;
        }),
    );
    authApi.register.mockResolvedValue({ user: SESSION_USER });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /sign up/i }));
    expect(await screen.findByText(SESSION_USER.email)).toBeInTheDocument();

    await act(async () => {
      rejectMe(new Error("401 unauthorized"));
    });

    expect(screen.getByText(SESSION_USER.email)).toBeInTheDocument();
    expect(screen.queryByText("loading session")).not.toBeInTheDocument();
  });
});

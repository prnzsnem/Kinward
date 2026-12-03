import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { api } from "./api";
vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  api: vi.fn(),
}));
const mockedApi = vi.mocked(api);
let role: "OWNER" | "ADMIN" | "MEMBER";
let managementStatus: string;
let archived: boolean;
let signedIn: boolean;
let failSession: boolean;
const user = { id: "user1", email: "sam@example.com", fullName: "Sam Demo" };
const devices = () =>
  archived
    ? []
    : [
        {
          id: "device1",
          userId: user.id,
          deviceName: "My phone",
          platform: "ANDROID",
          managementStatus,
        },
      ];
beforeEach(() => {
  role = "MEMBER";
  managementStatus = "PENDING";
  archived = false;
  signedIn = true;
  failSession = false;
  mockedApi.mockReset();
  mockedApi.mockImplementation(async (path, options) => {
    if (path === "/auth/me") {
      if (failSession) throw new Error("Backend unavailable");
      return user;
    }
    if (path === "/auth/logout") {
      signedIn = false;
      return null;
    }
    if (path === "/families")
      return [{ id: "family1", name: "Our Family", role }];
    if (path.endsWith("/members"))
      return [
        { userId: user.id, email: user.email, fullName: user.fullName, role },
      ];
    if (path.endsWith("/withdraw-consent")) {
      managementStatus = "REVOKED";
      return null;
    }
    if (path.endsWith("/devices/device1") && options?.method === "DELETE") {
      archived = true;
      return null;
    }
    if (path.endsWith("/devices"))
      return options?.method === "POST" ? { id: "new-device" } : devices();
    if (path.endsWith("/policies")) return [];
    if (path.endsWith("/invitations"))
      return options?.method === "POST"
        ? { email: "new@example.com", token: "a".repeat(43) }
        : [];
    if (path.endsWith("/audit")) return [];
    throw new Error(`Unexpected test request: ${path}`);
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
async function open(tab: string) {
  render(<App />);
  await screen.findByRole("heading", {
    name: /A shared space/,
  });
  await userEvent.click(screen.getByRole("button", { name: tab }));
}
describe("family dashboard interactions", () => {
  it("lets a member withdraw consent while retaining an inactive record; has no archive control", async () => {
    await open("Devices");
    expect(
      screen.queryByRole("button", { name: "Archive record" }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Withdraw consent" }),
    );
    await screen.findByText("Consent withdrawn", { exact: true });
    expect(screen.getByText("My phone", { exact: true })).toBeVisible();
    expect(mockedApi).toHaveBeenCalledWith(
      "/families/family1/devices/device1/withdraw-consent",
      { method: "POST" },
    );
    expect(
      screen.queryByRole("button", { name: "Withdraw consent" }),
    ).not.toBeInTheDocument();
  });
  it("lets an administrator archive the record and removes it from the visible list", async () => {
    role = "ADMIN";
    await open("Devices");
    await userEvent.click(
      screen.getByRole("button", { name: "Archive record" }),
    );
    await screen.findByRole("heading", { name: "No devices yet" });
    expect(mockedApi).toHaveBeenCalledWith(
      "/families/family1/devices/device1",
      { method: "DELETE" },
    );
  });
  it("requires an affirmative consent checkbox before posting an inventory record", async () => {
    await open("Devices");
    await userEvent.type(screen.getByLabelText("Device name"), "Second phone");
    await userEvent.click(
      screen.getByRole("button", { name: "Add device record" }),
    );
    expect(
      mockedApi.mock.calls.some(
        ([path, options]) =>
          path.endsWith("/devices") && options?.method === "POST",
      ),
    ).toBe(false);
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(
      screen.getByRole("button", { name: "Add device record" }),
    );
    await waitFor(() =>
      expect(mockedApi).toHaveBeenCalledWith("/families/family1/devices", {
        method: "POST",
        body: JSON.stringify({
          deviceName: "Second phone",
          platform: "ANDROID",
          consentConfirmed: true,
        }),
      }),
    );
  });
  it("limits admin invitation choices to members and displays the new private code", async () => {
    role = "ADMIN";
    await open("Members");
    const select = screen.getByLabelText("Family role");
    expect(select.querySelectorAll("option")).toHaveLength(1);
    await userEvent.type(
      screen.getByLabelText("Email address"),
      "new@example.com",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Create invitation" }),
    );
    expect(await screen.findByLabelText("Invitation code")).toHaveValue(
      "a".repeat(43),
    );
    expect(mockedApi).toHaveBeenCalledWith("/families/family1/invitations", {
      method: "POST",
      body: JSON.stringify({ email: "new@example.com", role: "MEMBER" }),
    });
  });
  it("allows the owner to select an administrator invitation", async () => {
    role = "OWNER";
    await open("Members");
    await userEvent.selectOptions(
      screen.getByLabelText("Family role"),
      "ADMIN",
    );
    await userEvent.type(
      screen.getByLabelText("Email address"),
      "new@example.com",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Create invitation" }),
    );
    await waitFor(() =>
      expect(mockedApi).toHaveBeenCalledWith("/families/family1/invitations", {
        method: "POST",
        body: JSON.stringify({ email: "new@example.com", role: "ADMIN" }),
      }),
    );
  });
  it("signs out through the backend before showing the login screen", async () => {
    await open("Overview");
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out" }),
    );
    await screen.findByRole("heading", { name: "Welcome back." });
    expect(signedIn).toBe(false);
    expect(mockedApi).toHaveBeenCalledWith("/auth/logout", { method: "POST" });
  });
  it("shows a reconnect action when the backend cannot be reached", async () => {
    failSession = true;
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend unavailable",
    );
    failSession = false;
    await userEvent.click(screen.getByRole("button", { name: "Reconnect" }));
    await screen.findByRole("heading", {
      name: /A shared space/,
    });
  });
});

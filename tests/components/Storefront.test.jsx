import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "../../src/api/client";
import useAuth from "../../src/hooks/useAuth";
import StorefrontPage from "../../src/features/customer/storefront/StorefrontPage";

vi.mock("../../src/api/client", () => ({ api: { get: vi.fn() } }));
vi.mock("../../src/hooks/useAuth", () => ({ default: vi.fn() }));
vi.mock("../../src/features/customer/cart/useAddToCart", () => ({
  default: () => ({ addedProducts: [] }),
}));

const customer = { status: "authenticated", user: { id: "customer" }, generation: 1 };
const results = (name) => ({ items: [{
  id: "product", name, category: { name: "Laptop" }, primaryImageUrl: null,
  representativeVariantId: "variant", availability: { status: "IN_STOCK" },
  displayPrice: { amount: 250000, currency: "VND" },
}] });

function mount() {
  const client = new QueryClient();
  const page = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter><StorefrontPage /></MemoryRouter>
    </QueryClientProvider>
  );
  const { rerender } = render(page());
  return () => rerender(page());
}

beforeEach(() => {
  api.get.mockReset();
  useAuth.mockReturnValue({ status: "guest", generation: 0 });
});

it("loads public cards and distinguishes filtered results from an empty feed", async () => {
  api.get.mockResolvedValue(results("Public laptop"));
  mount();
  expect(await screen.findByRole("link", { name: /Public laptop/ })).toHaveAttribute("href", "/products/product");
  expect(api.get).toHaveBeenCalledWith("/api/recommendations", { limit: 10 }, expect.objectContaining({ auth: false }));
  expect(screen.getByText("250.000₫")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "missing" } });
  expect(screen.getByText(/bộ lọc hiện tại/)).toBeInTheDocument();
});

it("waits for session resolution and clears private cards immediately on logout", async () => {
  useAuth.mockReturnValue({ status: "checking" });
  api.get.mockResolvedValueOnce(results("Private laptop")).mockResolvedValueOnce({ items: [] });
  const refresh = mount();
  expect(api.get).not.toHaveBeenCalled();
  useAuth.mockReturnValue(customer);
  refresh();
  await screen.findByText("Private laptop");
  expect(api.get).toHaveBeenCalledWith("/api/me/recommendations", { limit: 10 }, expect.objectContaining({ auth: true }));
  useAuth.mockReturnValue({ status: "guest", generation: 2 });
  refresh();
  expect(screen.queryByText("Private laptop")).toBeNull();
  await screen.findByText("Hiện chưa có sản phẩm gợi ý.");
});

it("uses the general heading when personalized recommendations fail", async () => {
  useAuth.mockReturnValue(customer);
  api.get.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce(results("Fallback laptop"));
  mount();
  await screen.findByText("Fallback laptop");
  expect(screen.getByRole("heading", { name: "Sản phẩm gợi ý" })).toBeInTheDocument();
  expect(api.get.mock.calls[1][2].auth).toBe(false);
});

it("cancels an outstanding private request when the customer changes", async () => {
  useAuth.mockReturnValue(customer);
  api.get.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce(results("New account"));
  const refresh = mount();
  const { signal } = api.get.mock.calls[0][2];
  useAuth.mockReturnValue({ ...customer, user: { id: "other" }, generation: 2 });
  refresh();
  expect(signal.aborted).toBe(true);
  await screen.findByText("New account");
  expect(screen.getByRole("heading", { name: "Gợi ý dành cho bạn" })).toBeInTheDocument();
});

it("retries a failed feed without reloading the page", async () => {
  api.get.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce(results("Recovered laptop"));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
  await screen.findByText("Recovered laptop");
  expect(screen.queryByRole("alert")).toBeNull();
});

import { brands, laptopFilters } from '../mocks/catalogFilters';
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

const feed = vi.fn();
const homepage = vi.fn();
const catalog = vi.fn();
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
  feed.mockReset();
  homepage.mockReset().mockResolvedValue({ banners: [], featuredProducts: [] });
  catalog.mockReset().mockResolvedValue({ items: [], totalPages: 0 });
  api.get.mockReset().mockImplementation((path, params, options) => {
    if (path === "/api/homepage") return homepage(options);
    if (path === "/api/store") return Promise.resolve({ store: { name: "Chạm Tech", hotline: "1900 8888", email: "support@chamtech.vn" }, branches: [], shippingFee: 0 });
    if (path === "/api/categories") return Promise.resolve([{ id: "cat", name: "Máy ảnh", parentCategoryId: null }]);
    if (path === "/api/brands") return Promise.resolve(brands);
    if (path === "/api/categories/cat/filters") return Promise.resolve(laptopFilters);
    if (path === "/api/products") return catalog(params, options);
    return feed(path, params, options);
  });
  useAuth.mockReturnValue({ status: "guest", generation: 0 });
});

it("renders public banners and curated cards independently of recommendations", async () => {
  homepage.mockResolvedValue({
    banners: [
      { title: "Laptop sale", imageUrl: "/sale.png", linkPath: "/products" },
      { title: "New arrivals", subtitle: "This week", imageUrl: "/new.png", linkPath: "/products/product" },
      { title: "Coming soon", imageUrl: "/soon.png" },
      { title: "External", imageUrl: "/external.png", linkPath: "//example.com" },
    ],
    featuredProducts: results("Featured laptop").items,
  });
  feed.mockResolvedValue({ items: [] });
  mount();
  await screen.findByRole("heading", { name: "Laptop sale" });
  expect(homepage).toHaveBeenCalledWith(expect.objectContaining({ auth: false }));
  expect(screen.getByRole("link", { name: "Xem chi tiết" })).toHaveAttribute("href", "/products");
  fireEvent.click(screen.getByRole("button", { name: /Xem banner 2/ }));
  expect(screen.getByText("This week")).toBeInTheDocument();
  expect(screen.getByRole("presentation")).toHaveAttribute("src", "/new.png");
  expect(screen.getByRole("link", { name: "Xem chi tiết" })).toHaveAttribute("href", "/products/product");
  for (const index of [3, 4]) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`Xem banner ${index}`) }));
    expect(screen.getByRole("button", { name: "Xem chi tiết" })).toBeDisabled();
  }
  expect(screen.getByRole("link", { name: /Featured laptop/ })).toHaveAttribute("href", "/products/product");
});

it("keeps recommendations available if homepage content fails", async () => {
  homepage.mockRejectedValue(new Error("Unavailable"));
  feed.mockResolvedValue(results("Recommended laptop"));
  mount();
  await screen.findByText("Recommended laptop");
  expect(screen.queryByRole("region", { name: "Tin nổi bật" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Sản phẩm nổi bật" })).toBeNull();
});

it("loads public cards and distinguishes filtered results from an empty feed", async () => {
  feed.mockResolvedValue(results("Public laptop"));
  mount();
  expect(await screen.findByRole("link", { name: /Public laptop/ })).toHaveAttribute("href", "/products/product");
  expect(feed).toHaveBeenCalledWith("/api/recommendations", { limit: 10 }, expect.objectContaining({ auth: false }));
  expect(screen.getByText("250.000₫")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "missing" } });
  await screen.findByText(/bộ lọc hiện tại/);
  expect(catalog).toHaveBeenCalledWith(expect.objectContaining({ q: "missing" }), expect.objectContaining({ auth: false }));
});

it("waits for session resolution and clears private cards immediately on logout", async () => {
  useAuth.mockReturnValue({ status: "checking" });
  feed.mockResolvedValueOnce(results("Private laptop")).mockResolvedValueOnce({ items: [] });
  const refresh = mount();
  expect(feed).not.toHaveBeenCalled();
  useAuth.mockReturnValue(customer);
  refresh();
  await screen.findByText("Private laptop");
  expect(feed).toHaveBeenCalledWith("/api/me/recommendations", { limit: 10 }, expect.objectContaining({ auth: true }));
  useAuth.mockReturnValue({ status: "guest", generation: 2 });
  refresh();
  expect(screen.queryByText("Private laptop")).toBeNull();
  await screen.findByText("Hiện chưa có sản phẩm gợi ý.");
});

it("uses the general heading when personalized recommendations fail", async () => {
  useAuth.mockReturnValue(customer);
  feed.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce(results("Fallback laptop"));
  mount();
  await screen.findByText("Fallback laptop");
  expect(screen.getByRole("heading", { name: "Sản phẩm gợi ý" })).toBeInTheDocument();
  expect(feed.mock.calls[1][2].auth).toBe(false);
});

it("cancels an outstanding private request when the customer changes", async () => {
  useAuth.mockReturnValue(customer);
  feed.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce(results("New account"));
  const refresh = mount();
  const { signal } = feed.mock.calls[0][2];
  useAuth.mockReturnValue({ ...customer, user: { id: "other" }, generation: 2 });
  refresh();
  expect(signal.aborted).toBe(true);
  await screen.findByText("New account");
  expect(screen.getByRole("heading", { name: "Gợi ý dành cho bạn" })).toBeInTheDocument();
});

it("retries a failed feed without reloading the page", async () => {
  feed.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce(results("Recovered laptop"));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
  await screen.findByText("Recovered laptop");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("combines category and brand IDs and resets paging for discovery", async () => {
  feed.mockResolvedValue(results("Recommended"));
  catalog.mockResolvedValue({ ...results("Catalog item"), totalPages: 3 });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Máy ảnh" }));
  await screen.findByText("Catalog item");
  expect(catalog.mock.lastCall[0].categoryId).toBe("cat");
  await screen.findByRole("option", { name: "Dell" });
  expect(screen.queryByRole("option", { name: "Apple" })).toBeNull();
  fireEvent.change(await screen.findByRole("combobox"), { target: { value: "new-dell" } });
  fireEvent.click(await screen.findByRole("button", { name: "Trang sau" }));
  expect(catalog.mock.lastCall[0]).toMatchObject({ categoryId: "cat", brandId: "new-dell", page: 1 });
  fireEvent.click(screen.getByRole("button", { name: /Máy ảnh · Giá/ }));
  expect(catalog.mock.lastCall[0]).toMatchObject({ categoryId: "cat", sort: "price-asc", page: 0 });
  expect(catalog.mock.lastCall[0].brandId).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "Về gợi ý" }));
  await screen.findByText("Recommended");
});

it("returns to recommendations after catalog failure", async () => {
  feed.mockResolvedValue(results("Recommended"));
  catalog.mockRejectedValue(new Error("Unavailable"));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Xem tất cả sản phẩm" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Về gợi ý" }));
  await screen.findByText("Recommended");
});

it("shows live child categories and live brands without requesting details", async () => {
  feed.mockResolvedValue(results("Recommended"));
  api.get.mockImplementation((path, params, options) => {
    if (path === "/api/homepage") return homepage(options);
    if (path === "/api/store") return Promise.resolve({ store: { name: "Chạm Tech", hotline: "1900 8888", email: "support@chamtech.vn" }, branches: [], shippingFee: 0 });
    if (path === "/api/categories") return Promise.resolve([
      { id: "root", name: "Electronics", parentCategoryId: null },
      { id: "renamed-category", name: "Máy tính xách tay", parentCategoryId: "root" },
      { id: "other", name: "Máy ảnh", parentCategoryId: "root" },
    ]);
    if (path === "/api/brands") return Promise.resolve(brands);
    if (path === "/api/categories/cat/filters") return Promise.resolve(laptopFilters);
    if (path === "/api/products") return catalog(params, options);
    return feed(path, params, options);
  });
  mount();
  await screen.findByText("Recommended");
  expect(await screen.findByRole("button", { name: "Máy tính xách tay" })).toBeInTheDocument();
  expect(screen.queryByText(/Electronics/)).toBeNull();
  expect(screen.getAllByRole("option")).toHaveLength(3);
  expect(api.get.mock.calls.map(([path]) => path).sort()).toEqual(["/api/brands", "/api/categories", "/api/homepage", "/api/recommendations", "/api/store"]);
  fireEvent.click(screen.getByRole("button", { name: "Apple" }));
  expect(catalog.mock.lastCall[0].brandId).toBe("new-apple");
});

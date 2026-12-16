import { useQuery } from "@tanstack/react-query";
import useAuth from "../../../hooks/useAuth";
import { getRecommendations, getCategories, searchProducts } from "./storefrontApi";

export default function useStorefront(filters) {
  const { status, user, generation } = useAuth();
  const personalized = status === "authenticated";
  const recommendations = useQuery({
    queryKey: ["storefront", personalized, user?.id, generation],
    enabled: status !== "checking",
    queryFn: ({ signal }) => getRecommendations(personalized, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const categories = useQuery({
    queryKey: ["storefrontCategories"],
    queryFn: ({ signal }) => getCategories(signal),
    staleTime: 300000,
    retry: false,
  });

  const catalog = useQuery({
    queryKey: ["storefrontCatalog", filters],
    queryFn: ({ signal }) => searchProducts(filters, signal),
    enabled: Boolean(filters),
    retry: false,
    refetchOnWindowFocus: false,
  });

  return {
    categories,
    results: filters ? catalog : recommendations,
  };
}

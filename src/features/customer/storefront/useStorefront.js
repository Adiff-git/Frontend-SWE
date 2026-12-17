import { useQuery } from "@tanstack/react-query";
import useAuth from "../../../hooks/useAuth";
import { getHomepage, getRecommendations, getCategories, searchProducts } from "./storefrontApi";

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

  const homepage = useQuery({
    queryKey: ["storefrontHomepage"],
    queryFn: ({ signal }) => getHomepage(signal),
    gcTime: 0,
    retry: false,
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
    homepage,
    categories,
    results: filters ? catalog : recommendations,
  };
}

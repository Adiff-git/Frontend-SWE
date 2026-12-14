import { useQuery } from "@tanstack/react-query";
import useAuth from "../../../hooks/useAuth";
import { getRecommendations } from "./storefrontApi";

export default function useStorefront() {
  const { status, user, generation } = useAuth();
  const personalized = status === "authenticated";
  return useQuery({
    queryKey: ["storefront", personalized, user?.id, generation],
    enabled: status !== "checking",
    queryFn: ({ signal }) => getRecommendations(personalized, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

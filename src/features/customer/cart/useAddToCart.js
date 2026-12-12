import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import useAuth from "../../../hooks/useAuth";
import { addCartItem } from "./cartApi";
import { cartQueryKey } from "./cartQueries.js";
import { mapApiError } from "./cartReasons";

export default function useAddToCart() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isAuthenticated, user, generation } = useAuth();
  const [addedProducts, setAddedProducts] = useState([]);
  const [addingProductId, setAddingProductId] = useState(null);
  const [message, setMessage] = useState("");

  async function addToCart(product) {
    if (!product?.variantId) {
      setMessage("Sản phẩm chưa có biến thể để thêm vào giỏ hàng.");
      return;
    }

    if (!isAuthenticated) {
      navigate("/login", { state: { from: location } });
      return;
    }

    setMessage("");
    setAddingProductId(product.id);
    try {
      await addCartItem({ productVariantId: product.variantId, quantity: 1 });
      setAddedProducts((current) => current.includes(product.id) ? current : [...current, product.id]);
      if (user?.id) await queryClient.invalidateQueries({ queryKey: cartQueryKey(user.id, generation) });
    } catch (error) {
      setMessage(mapApiError(error));
    } finally {
      setAddingProductId(null);
    }
  }

  return { addToCart, addedProducts, addingProductId, message };
}

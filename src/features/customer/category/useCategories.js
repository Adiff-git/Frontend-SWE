import { useEffect, useState } from "react";
import { getCategories } from "./categoryApi";

export default function useCategories() {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let ignore = false;
    getCategories()
      .then((data) => { if (!ignore) setCategories(data); })
      .catch((error) => console.error(error));
    return () => { ignore = true; };
  }, []);

  return categories;
}
"use client";

import { useEffect, useState } from "react";

const KEY = "car-quiz:name";

export function useName() {
  const [name, setNameState] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setNameState(localStorage.getItem(KEY) ?? "");
    setLoaded(true);
  }, []);

  const setName = (v: string) => {
    const trimmed = v.slice(0, 12);
    setNameState(trimmed);
    localStorage.setItem(KEY, trimmed);
  };

  return { name, setName, loaded };
}

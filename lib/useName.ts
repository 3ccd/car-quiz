"use client";

import { useEffect, useState } from "react";

const KEY = "car-quiz:name";

export function useName() {
  const [name, setNameState] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      setNameState((localStorage.getItem(KEY) ?? "").slice(0, 12));
    } catch {
      // Private browser settings can disable storage.
    }
    setLoaded(true);
  }, []);

  const rememberName = (value: string) => {
    try {
      localStorage.setItem(KEY, value);
    } catch {
      // Joining still works without remembered names.
    }
  };

  return { name, setName: setNameState, rememberName, loaded };
}

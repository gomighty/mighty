import { useCallback, useState } from "react";

export function Counter({ title }: { title: string }) {
  const [count, setCount] = useState(0);
  const increment = useCallback(() => setCount((c) => c + 1), []);

  return (
    <>
      <h1>{title}</h1>
      <button type="button" onClick={increment}>
        {count}
      </button>
    </>
  );
}

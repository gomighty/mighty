import { useCallback, useState } from "react";

export default function Counter() {
  const [count, setCount] = useState(0);
  const click = useCallback(() => setCount((value) => value + 1), []);
  return (
    <button type="button" onClick={click}>
      Clicks {count}
    </button>
  );
}

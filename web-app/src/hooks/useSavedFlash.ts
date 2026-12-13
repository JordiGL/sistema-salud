import { useEffect, useState } from 'react';

/** `saved` es cierto durante un segundo después de llamar a `flash`. */
export function useSavedFlash() {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 1000);
    return () => clearTimeout(timer);
  }, [saved]);
  return { saved, flash: () => setSaved(true) };
}

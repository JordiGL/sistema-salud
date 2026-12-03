/** Deja "SpO2" y "kg" como se escriben aunque el texto vaya en mayúsculas por CSS. */
export function keepCase(text: string) {
  return text.split(/(SpO2|\bkg\b)/).map((part, i) =>
    i % 2 ? <span key={i} className="normal-case">{part}</span> : part,
  );
}

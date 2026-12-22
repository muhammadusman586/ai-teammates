export function withoutSourceMarkers(text: string) {
  return text.replace(/[ \t]?\uE200[\w\uE202-]*\uE201?/g, "")
}

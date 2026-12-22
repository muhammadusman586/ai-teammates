const BACKSPACE = 0xff08
const ENTER = 0xff0d

function keysym(character: string) {
  if (character === "\n") return ENTER
  const code = character.codePointAt(0)!
  return code <= 0xff ? code : 0x01000000 | code
}

export function typedKeys(before: string, after: string) {
  const from = Array.from(before)
  const to = Array.from(after)
  let same = 0
  while (same < from.length && from[same] === to[same]) same++
  return [
    ...from.slice(same).map(() => BACKSPACE),
    ...to.slice(same).map(keysym),
  ]
}

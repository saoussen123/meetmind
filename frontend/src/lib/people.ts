// "Adam Smith" → "AS" · "feriel@example.com" → "F" (an email is one word)
export function initialsOf(name: string): string {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
}

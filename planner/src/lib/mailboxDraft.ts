/** Unsaved answer text, kept on this device so a closed tab loses nothing. */
const key = (promptId: string, year?: string) =>
  `planner:mailboxDraft:${promptId}${year ? `:${year}` : ''}`

export function readDraft(promptId: string, year?: string): string {
  try {
    return localStorage.getItem(key(promptId, year)) ?? ''
  } catch {
    return ''
  }
}

export function writeDraft(promptId: string, text: string, year?: string): void {
  try {
    if (text) localStorage.setItem(key(promptId, year), text)
    else localStorage.removeItem(key(promptId, year))
  } catch {
    // storage unavailable: the text still lives in the field
  }
}

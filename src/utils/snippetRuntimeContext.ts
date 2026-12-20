import {
  expandSnippets,
  findReferencedSnippetVariables,
  snippetLocale,
  type Snippet,
  type SnippetVariableContext,
  type SnippetVariableName,
} from "./snippets";

const PROFILE_VARIABLES: ReadonlyArray<SnippetVariableName> = ["name", "first_name", "email"];

function needsProfile(needed: ReadonlySet<SnippetVariableName>): boolean {
  return PROFILE_VARIABLES.some((name) => needed.has(name));
}

// Accounts are gone, so {name}, {first_name} and {email} have no profile to read.
async function resolveActiveProfile(): Promise<{ name: string; email: string } | null> {
  return null;
}

async function readClipboardSafe(): Promise<string> {
  if (typeof window === "undefined") return "";
  try {
    const text = await window.electronAPI?.readClipboard?.();
    return typeof text === "string" ? text : "";
  } catch {
    return "";
  }
}

/**
 * Resolve runtime context (clipboard, signed-in profile) only for the variables
 * actually referenced by a template or matched snippet.
 */
export async function resolveSnippetRuntimeContext(
  needed: ReadonlySet<SnippetVariableName>,
  uiLanguage?: string | null
): Promise<SnippetVariableContext> {
  const context: SnippetVariableContext = {
    locale: snippetLocale(uiLanguage),
  };

  const wantClipboard = needed.has("clipboard");
  const wantProfile = needsProfile(needed);
  if (!wantClipboard && !wantProfile) return context;

  const [clipboard, profile] = await Promise.all([
    wantClipboard ? readClipboardSafe() : Promise.resolve(undefined),
    wantProfile ? resolveActiveProfile() : Promise.resolve(null),
  ]);

  if (clipboard !== undefined) context.clipboard = clipboard;
  if (profile) {
    if (profile.name) context.userName = profile.name;
    if (profile.email) context.userEmail = profile.email;
  }
  return context;
}

/**
 * Expand spoken snippets with runtime variable context, skipping IPC entirely
 * when no matched snippet references clipboard or profile variables.
 */
export async function expandSnippetsWithRuntimeContext(
  text: string,
  snippets?: Snippet[] | null,
  uiLanguage?: string | null
): Promise<string> {
  if (!text || !Array.isArray(snippets) || snippets.length === 0) return text;
  const needed = findReferencedSnippetVariables(text, snippets);
  if (!needed.has("clipboard") && !needsProfile(needed)) {
    return expandSnippets(text, snippets, { locale: snippetLocale(uiLanguage) });
  }
  const context = await resolveSnippetRuntimeContext(needed, uiLanguage);
  return expandSnippets(text, snippets, context);
}

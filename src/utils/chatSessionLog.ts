import type { ChatSessionData } from '../types';

/** Session ids end in `.json` (older VS Code) or `.jsonl` (VS Code 1.109 and later). */
export const SESSION_FILE_PATTERN = /\.jsonl?$/;

export function isSessionFile(fileName: string): boolean {
    return SESSION_FILE_PATTERN.test(fileName);
}

export function sessionIdOf(fileName: string): string {
    return fileName.replace(SESSION_FILE_PATTERN, '');
}

type Key = string | number;
type Container = Record<Key, unknown>;

/**
 * Rebuilds a chat session that VS Code saved as a `.jsonl` change log, with VS Code's own rules
 * (microsoft/vscode, src/vs/workbench/contrib/chat/common/model/objectMutationLog.ts):
 * - kind 0: the initial state;
 * - kind 1: set the value at path `k`;
 * - kind 2: push `v` to the array at `k`; if `i` is set, the array is first cut back to `i` items;
 * - kind 3: delete the value at `k`.
 * An unreadable line is skipped (the last line can be partial while Copilot is still writing).
 */
export function parseChatSessionLog(text: string): ChatSessionData {
    let state: unknown;
    for (const line of text.split('\n')) {
        if (!line.trim()) {
            continue;
        }
        let entry: { kind?: number; k?: Key[]; v?: unknown; i?: unknown };
        try {
            entry = JSON.parse(line);
        } catch {
            continue;
        }
        if (entry.kind === 0) {
            state = entry.v;
            continue;
        }
        if (state === undefined || !Array.isArray(entry.k) || entry.k.length === 0) {
            continue;
        }
        let parent: unknown = state;
        for (const key of entry.k.slice(0, -1)) {
            parent = parent !== null && typeof parent === 'object' ? (parent as Container)[key] : undefined;
        }
        if (parent === null || typeof parent !== 'object') {
            continue;
        }
        const target = parent as Container;
        const key = entry.k[entry.k.length - 1];
        if (entry.kind === 1) {
            target[key] = entry.v;
        } else if (entry.kind === 3) {
            target[key] = undefined;
        } else if (entry.kind === 2) {
            const array = Array.isArray(target[key]) ? (target[key] as unknown[]) : [];
            if (typeof entry.i === 'number' && Number.isInteger(entry.i) && entry.i >= 0 && entry.i < array.length) {
                array.length = entry.i;
            }
            if (Array.isArray(entry.v)) {
                array.push(...entry.v);
            }
            target[key] = array;
        }
    }
    if (state === undefined || state === null || typeof state !== 'object') {
        throw new Error('The chat session log has no initial entry.');
    }
    return state as ChatSessionData;
}

/** Parses a session file's text, `.json` or `.jsonl`, by its file name. */
export function parseSessionText(fileName: string, text: string): ChatSessionData {
    return fileName.endsWith('.jsonl') ? parseChatSessionLog(text) : (JSON.parse(text) as ChatSessionData);
}

import * as assert from 'assert';
import * as path from 'path';
import { isSessionFile, parseChatSessionLog, parseSessionText, sessionIdOf } from '../utils/chatSessionLog';
import { resolveUserDir } from '../utils/userData';

const log = (...entries: unknown[]): string => entries.map(e => JSON.stringify(e)).join('\n') + '\n';
const init = (requests: unknown[] = []) => ({ kind: 0, v: { version: 3, requests } });

suite('chatSessionLog', () => {
    test('rebuilds requests pushed after the initial state', () => {
        const s = parseChatSessionLog(log(
            init(),
            { kind: 2, k: ['requests'], v: [{ requestId: 'r1', message: { text: 'hello' }, response: [] }] },
            { kind: 1, k: ['customTitle'], v: 'My chat' }
        ));
        assert.strictEqual(s.requests?.length, 1);
        assert.strictEqual((s as { customTitle?: string }).customTitle, 'My chat');
    });

    test('a push with i first cuts the array back to i items (VS Code rule)', () => {
        const s = parseChatSessionLog(log(
            init([{ requestId: 'r1', response: [{ value: 'a' }, { value: 'b' }, { value: 'old' }] }]),
            { kind: 2, k: ['requests', 0, 'response'], i: 2, v: [{ value: 'new' }] }
        ));
        assert.deepStrictEqual((s.requests?.[0] as { response: unknown[] }).response, [{ value: 'a' }, { value: 'b' }, { value: 'new' }]);
    });

    test('a push without i appends', () => {
        const s = parseChatSessionLog(log(
            init([{ requestId: 'r1', response: [{ value: 'a' }] }]),
            { kind: 2, k: ['requests', 0, 'response'], v: [{ value: 'b' }] }
        ));
        assert.strictEqual((s.requests?.[0] as { response: unknown[] }).response.length, 2);
    });

    test('an i past the end, negative or not a whole number never grows the array', () => {
        const s = parseChatSessionLog(log(
            init([{ requestId: 'r1', response: [{ value: 'a' }] }]),
            { kind: 2, k: ['requests', 0, 'response'], i: 9, v: [] },
            { kind: 2, k: ['requests', 0, 'response'], i: -1, v: [] },
            { kind: 2, k: ['requests', 0, 'response'], i: 0.5, v: [] }
        ));
        assert.strictEqual((s.requests?.[0] as { response: unknown[] }).response.length, 1);
    });

    test('kind 3 deletes a value and keeps its siblings', () => {
        const s = parseChatSessionLog(log(
            init([{ requestId: 'r1', result: { errorDetails: 'x' } }]),
            { kind: 3, k: ['requests', 0, 'result'] }
        ));
        const r = s.requests?.[0] as { requestId: string; result?: unknown };
        assert.strictEqual(r.result, undefined);
        assert.strictEqual(r.requestId, 'r1');
    });

    test('skips a partial last line and a path that does not exist', () => {
        const s = parseChatSessionLog(log(
            init(),
            { kind: 1, k: ['missing', 'deep'], v: 1 }
        ) + '{"kind":2,"k":["requests"],"v":[{"reque');
        assert.strictEqual(s.requests?.length, 0);
    });

    test('a log with no initial entry is an error', () => {
        assert.throws(() => parseChatSessionLog(log({ kind: 1, k: ['customTitle'], v: 'x' })));
    });

    test('parseSessionText picks the reader by file name', () => {
        const json = JSON.stringify({ requests: [{ requestId: 'r1' }] });
        assert.strictEqual(parseSessionText('a.json', json).requests?.length, 1);
        assert.strictEqual(parseSessionText('a.jsonl', log(init([{ requestId: 'r1' }]))).requests?.length, 1);
    });

    test('session file names and ids', () => {
        assert.ok(isSessionFile('abc.json'));
        assert.ok(isSessionFile('abc.jsonl'));
        assert.ok(!isSessionFile('abc.json.bak'));
        assert.strictEqual(sessionIdOf('abc.jsonl'), 'abc');
        assert.strictEqual(sessionIdOf('abc.json'), 'abc');
    });
});

suite('resolveUserDir', () => {
    const home = path.join(path.sep, 'home', 'u');

    test('uses the extension global storage folder when VS Code gives one', () => {
        const user = path.join(home, 'some', 'User');
        assert.strictEqual(resolveUserDir(path.join(user, 'globalStorage', 'arbuzov.copilot-chat-history'), 'Visual Studio Code'), user);
    });

    test('falls back to the default folder per platform', () => {
        assert.strictEqual(resolveUserDir(undefined, 'Visual Studio Code', 'darwin', {}, home),
            path.join(home, 'Library', 'Application Support', 'Code', 'User'));
        assert.strictEqual(resolveUserDir(undefined, 'Visual Studio Code', 'linux', {}, home),
            path.join(home, '.config', 'Code', 'User'));
        assert.strictEqual(resolveUserDir(undefined, 'Visual Studio Code - Insiders', 'linux', { XDG_CONFIG_HOME: path.join(home, 'cfg') }, home),
            path.join(home, 'cfg', 'Code - Insiders', 'User'));
        assert.strictEqual(resolveUserDir(undefined, 'Visual Studio Code', 'win32', { APPDATA: path.join(home, 'Roaming') }, home),
            path.join(home, 'Roaming', 'Code', 'User'));
    });
});

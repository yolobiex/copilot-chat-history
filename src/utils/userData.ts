import * as os from 'os';
import * as path from 'path';

/**
 * The VS Code "User" folder, which holds `workspaceStorage`, on Windows, macOS and Linux.
 *
 * Preferred: derived from the extension's own global storage folder (`<User>/globalStorage/<extension id>`),
 * which also covers Insiders, VSCodium and portable installs. Fallback: the default folder per platform.
 */
export function resolveUserDir(
    globalStorageFsPath: string | undefined,
    appName: string,
    platform: NodeJS.Platform = process.platform,
    env: NodeJS.ProcessEnv = process.env,
    home: string = os.homedir()
): string {
    if (globalStorageFsPath) {
        return path.dirname(path.dirname(globalStorageFsPath));
    }
    const product = appName.includes('Insiders') ? 'Code - Insiders' : 'Code';
    if (platform === 'win32') {
        return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), product, 'User');
    }
    if (platform === 'darwin') {
        return path.join(home, 'Library', 'Application Support', product, 'User');
    }
    return path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), product, 'User');
}

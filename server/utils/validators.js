const RESERVED_ENV_KEYS = new Set([
    'PORT',
    'USER_ID',
    'PATH',
    'HOME',
    'PYTHONUNBUFFERED',
    'NODE_OPTIONS',
    'LD_PRELOAD',
    'LD_LIBRARY_PATH',
    'PYTHONPATH',
    'NODE_PATH',
    '__PROTO__'
]);

function isValidAppName(name) {
    return typeof name === 'string' && /^[a-z0-9][a-z0-9-]{1,38}$/.test(name);
}

function parseGithubUrl(url) {
    if (typeof url !== 'string') return null;

    const match = url.trim().match(/^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/);
    if (!match) return null;

    const owner = match[1];
    const repo = match[2];

    if (!owner || !repo || repo === '.' || repo === '..') return null;

    return {
        owner,
        repo,
        cloneUrl: `https://github.com/${owner}/${repo}.git`
    };
}

function sanitizeEnvVars(obj) {
    if (obj === undefined || obj === null) {
        return { ok: true, vars: {} };
    }

    if (typeof obj !== 'object' || Array.isArray(obj) || Object.prototype.toString.call(obj) !== '[object Object]') {
        return { ok: false, error: 'envVars must be an object' };
    }

    const keys = Object.keys(obj);
    if (keys.length > 50) {
        return { ok: false, error: 'envVars must contain at most 50 keys' };
    }

    const vars = {};

    for (const key of keys) {
        if (key.length > 100 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
            return { ok: false, error: `Invalid environment variable name: ${key}` };
        }

        if (RESERVED_ENV_KEYS.has(key.toUpperCase())) {
            return { ok: false, error: `Reserved environment variable: ${key}` };
        }

        const value = obj[key];
        const valueType = typeof value;

        if (valueType !== 'string' && valueType !== 'number' && valueType !== 'boolean') {
            return { ok: false, error: `Invalid value for environment variable: ${key}` };
        }

        const stringValue = String(value);

        if (stringValue.length > 4096) {
            return { ok: false, error: `Value for environment variable is too long: ${key}` };
        }

        if (stringValue.includes('\0')) {
            return { ok: false, error: `Value for environment variable contains a null byte: ${key}` };
        }

        vars[key] = stringValue;
    }

    return { ok: true, vars };
}

function checkZipEntries(entries) {
    if (!Array.isArray(entries)) {
        return { ok: false, error: 'Invalid ZIP entries' };
    }

    if (entries.length > 2000) {
        return { ok: false, error: 'ZIP contains too many entries (max 2000)' };
    }

    let totalSize = 0;

    for (const entry of entries) {
        const name = entry && entry.entryName;
        if (typeof name !== 'string') {
            return { ok: false, error: 'Invalid ZIP entry name' };
        }

        const size = entry.header && typeof entry.header.size === 'number' ? entry.header.size : 0;
        totalSize += size;

        if (totalSize > 100 * 1024 * 1024) {
            return { ok: false, error: 'ZIP contents exceed 100 MB' };
        }

        if (name.includes('\0')) {
            return { ok: false, error: `Unsafe ZIP entry: ${name}` };
        }

        if (name.startsWith('/') || name.startsWith('\\') || /^[A-Za-z]:/.test(name)) {
            return { ok: false, error: `Absolute path in ZIP: ${name}` };
        }

        const segments = name.split(/[\\/]/);
        if (segments.includes('..')) {
            return { ok: false, error: `Path traversal in ZIP: ${name}` };
        }
    }

    return { ok: true };
}

function findRequiredFiles(entries) {
    const found = {
        worker: false,
        runtimeTxt: false,
        packageJson: false,
        requirementsTxt: false
    };

    if (!Array.isArray(entries)) return found;

    for (const entry of entries) {
        if (!entry || entry.isDirectory) continue;

        const name = entry.entryName;
        if (typeof name !== 'string' || name.endsWith('/') || name.endsWith('\\')) continue;
        if (name.includes('\0')) continue;

        const segments = name.split(/[\\/]/).filter(segment => segment !== '');
        if (segments.length === 0 || segments.length > 2) continue;
        if (segments.includes('__MACOSX')) continue;

        const baseName = segments[segments.length - 1];

        if (baseName === 'Worker') found.worker = true;
        else if (baseName === 'runtime.txt') found.runtimeTxt = true;
        else if (baseName === 'package.json') found.packageJson = true;
        else if (baseName === 'requirements.txt') found.requirementsTxt = true;
    }

    return found;
}

module.exports = {
    isValidAppName,
    parseGithubUrl,
    sanitizeEnvVars,
    checkZipEntries,
    findRequiredFiles
};

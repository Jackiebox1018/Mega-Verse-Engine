import { compact } from './dex.js';

const ram = new Map(),
    pending = new Map();
let dbPromise;
function open() {
    if (!dbPromise)
        dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open('mve-canon-02', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('forms', { keyPath: 'id' });
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
            req.onblocked = () => reject(Error('Storage in use'));
        });
    return dbPromise;
}
async function run(method, ...args) {
    const db = await open();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('forms', ['get', 'getAllKeys'].includes(method) ? 'readonly' : 'readwrite');
        const req = tx.objectStore('forms')[method](...args);
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error);
    });
}
export async function cachedIds() {
    const keys = await run('getAllKeys').catch(() => []);
    return new Set([...keys, ...ram.keys()]);
}
export async function clearCache() {
    if (pending.size) throw Error('Wait for active lookups to finish first.');
    ram.clear();
    await run('clear');
}
async function fetchForm(form, force) {
    const old = ram.get(form.id) ?? (await run('get', form.id).catch(() => null));
    const hit = old?.slug === form.slug ? old : null;
    if (hit && !force) return { data: hit, source: hit.temporary ? 'Session' : 'Cached' };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 16000);
    try {
        if (!/^[a-z0-9-]+$/.test(form.slug)) throw Error('Invalid form');
        const res = await fetch('https://pokeapi.co/api/v2/pokemon/' + form.slug + '/', {
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            signal: controller.signal,
            cache: force ? 'reload' : 'default',
        });
        if (!res.ok) throw Error('PokéAPI returned HTTP ' + res.status);
        const data = compact(await res.json(), form);
        try {
            await run('put', data);
        } catch {
            data.temporary = true;
        }
        ram.set(data.id, data);
        return { data, source: data.temporary ? 'Session only' : 'PokéAPI' };
    } catch (err) {
        if (hit) return { data: hit, source: 'Refresh failed · saved copy' };
        throw Error(
            'No saved record. ' +
                (err.name === 'AbortError' ? 'The request timed out.' : err.message + '.') +
                ' Check access to pokeapi.co and try again.',
        );
    } finally {
        clearTimeout(timeout);
    }
}
export function loadForm(form, force = false) {
    if (!pending.has(form.id))
        pending.set(
            form.id,
            fetchForm(form, force).finally(() => pending.delete(form.id)),
        );
    return pending.get(form.id);
}

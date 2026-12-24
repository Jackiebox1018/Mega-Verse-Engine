import { compact, compactMove, clean, title } from './dex.js';

const ram = new Map(),
    pending = new Map(),
    moveRam = new Map(),
    movePending = new Map();
let dbPromise;

function open() {
    if (!dbPromise)
        dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open('mve-canon-02', 2);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('forms'))
                    db.createObjectStore('forms', { keyPath: 'id' });
                if (!db.objectStoreNames.contains('moves'))
                    db.createObjectStore('moves', { keyPath: 'slug' });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
            req.onblocked = () => reject(Error('Storage in use'));
        });
    return dbPromise;
}

async function run(store, method, ...args) {
    const db = await open();
    return new Promise((resolve, reject) => {
        const ro = ['get', 'getAll', 'getAllKeys'].includes(method);
        const tx = db.transaction(store, ro ? 'readonly' : 'readwrite');
        const req = tx.objectStore(store)[method](...args);
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error);
    });
}

export async function cachedIds() {
    const keys = await run('forms', 'getAllKeys').catch(() => []);
    return new Set([...keys, ...ram.keys()]);
}

export async function warmMoveCache() {
    const all = await run('moves', 'getAll').catch(() => []);
    for (const m of all) if (m?.slug) moveRam.set(m.slug, m);
    return moveRam;
}

export function getCachedMoves() {
    return [...moveRam.values()];
}

export async function clearCache() {
    if (pending.size || movePending.size) throw Error('Wait for active lookups to finish first.');
    ram.clear();
    moveRam.clear();
    await run('forms', 'clear');
    await run('moves', 'clear');
}

async function fetchForm(form, force) {
    const old = ram.get(form.id) ?? (await run('forms', 'get', form.id).catch(() => null));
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
        if (!res.ok) throw Error('Pok\u00e9API returned HTTP ' + res.status);
        const data = compact(await res.json(), form);
        try {
            await run('forms', 'put', data);
        } catch {
            data.temporary = true;
        }
        ram.set(data.id, data);
        return { data, source: data.temporary ? 'Session only' : 'Pok\u00e9API' };
    } catch (err) {
        if (hit) return { data: hit, source: 'Refresh failed \u00b7 saved copy' };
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

async function fetchMove(slug, force) {
    const old = moveRam.get(slug) ?? (await run('moves', 'get', slug).catch(() => null));
    if (old && !force) return { data: old, source: old.temporary ? 'Session' : 'Cached' };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 16000);
    try {
        if (!/^[a-z0-9-]+$/.test(slug)) throw Error('Invalid move name');
        const res = await fetch('https://pokeapi.co/api/v2/move/' + slug + '/', {
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            signal: controller.signal,
            cache: force ? 'reload' : 'default',
        });
        if (!res.ok) throw Error('Pok\u00e9API returned HTTP ' + res.status);
        const data = compactMove(await res.json());
        if (data.id > 742) throw Error(data.name + ' (#' + data.id + ') is outside the Gen VII 1\u2013742 ID range.');
        try {
            await run('moves', 'put', data);
        } catch {
            data.temporary = true;
        }
        moveRam.set(data.slug, data);
        return { data, source: data.temporary ? 'Session only' : 'Pok\u00e9API' };
    } catch (err) {
        if (old) return { data: old, source: 'Refresh failed \u00b7 saved copy' };
        throw Error(
            'Move lookup failed. ' +
                (err.name === 'AbortError' ? 'The request timed out.' : err.message),
        );
    } finally {
        clearTimeout(timeout);
    }
}

export function loadMove(nameOrSlug, force = false) {
    const raw = String(nameOrSlug ?? '').trim().toLowerCase();
    const slug = /^[a-z0-9-]+$/.test(raw) ? raw : clean(raw).replace(/\s+/g, '-');
    if (!slug) return Promise.reject(Error('Enter a move name.'));
    if (!movePending.has(slug))
        movePending.set(
            slug,
            fetchMove(slug, force).finally(() => movePending.delete(slug)),
        );
    return movePending.get(slug);
}

// Name index only; never inject incomplete catalog rows into battle context.
let catalogRows = [], catalogRequest;
export function getMoveCatalog() { return catalogRows; }
export function loadMoveCatalog() {
    if (catalogRows.length) return Promise.resolve(catalogRows);
    if (!catalogRequest) catalogRequest = (async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 16000);
        try {
        const res = await fetch('https://pokeapi.co/api/v2/move/?limit=742', {credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal});
        if (!res.ok) throw Error('Move catalog HTTP ' + res.status);
        const raw = await res.json();
        const rows = (raw.results || []).map(r => ({id:Number(r.url.match(/\/move\/(\d+)\/?$/)?.[1]), slug:r.name, name:title(r.name), classification:'official-baseline', catalogOnly:true, tags:[]})).filter(r => Number.isInteger(r.id) && r.id >= 1 && r.id <= 742);
        if (new Set(rows.map(r=>r.id)).size !== 742 || rows.length !== 742) throw Error('Incomplete canonical move index');
        return catalogRows = rows;
        } finally { clearTimeout(timer); }
    })().finally(() => { catalogRequest = null; });
    return catalogRequest;
}

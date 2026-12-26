import {resolved, classifyMove, resolveAbility, bundledMoveCatalog} from './dex.js';
import {resolveRedux} from './learnsets.js';
const copy = x => JSON.parse(JSON.stringify(x));
const key = s => String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const rename = s => typeof s === 'string' ? s.replace(/Rule 6/g,'Offense Rule') : s;
export function createProvider({database, abilities, moves, rawMoves = () => null}) {
  function exportSnapshot() {
    const p=database(), a=abilities(), m=moves();
    if (!p || !a || !m) throw Error('MVC: import Alola, ability and move packs first');
    const forms=[...p.records.map(r=>({...r, effective:resolved(r), id:'alola:'+r.slug})), ...[...(p.special||[]),...(p.localForms||[])].map(r=>({...r,id:'form:'+key(r.form)}))];
    const snapshot={schema:'mvc.snapshot/1', campaign:'UBS/UFM', baseline:7, versions:{alola:p.edition,abilities:a.version,moves:m.version}, forms, abilities:a.abilities, aliases:a.migration_aliases, moves:m.moves.map(classifyMove), canonicalClassifications:bundledMoveCatalog.map(classifyMove), learnsets:forms.filter(r=>r.form.startsWith('Redux ')).map(r=>({formId:r.id,data:resolveRedux(r.form)})), rules:{ability:a.global_rules.map(rename),move:m.rules,offense:{id:'offense-rule',legacy:'Rule 6',mode:'additive-independent'}}, rawMoveRegistry:rawMoves(), warnings:['Redux embedded learnsets require reconciliation against V1.5.2 lorebook; not battle-authoritative.','Ability definitions are text, not executable callbacks.','Special form slot strings and unresolved records require review.']};
    return copy(snapshot);
  }
  return Object.freeze({version:1,exportSnapshot,getAbility(name){const a=resolveAbility(abilities(),name);return a?copy(a):null;}});
}

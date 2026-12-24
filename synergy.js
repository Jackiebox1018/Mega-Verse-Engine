import {clean, moveInteractions, moveConditions, additiveOffense, resolveAbility} from './dex.js';
export function abilityOptions(value) {
 return [...new Set((Array.isArray(value)?value:[value]).flatMap(v=>String(v||'').split(/\s*\/\s*|\s+or\s+|\s*,\s*/i)).map(v=>v.trim()).filter(v=>v&&!/^(none|pending|unspecified|—)$/i.test(v)))];
}
export function synergy(m, main, passive, registry) {
 const slots=[...new Set([main,...abilityOptions(passive)].filter(Boolean))];
 const known=slots.filter(n=>resolveAbility(registry,n));
 const has=n=>known.some(x=>clean(x)===clean(n));
 const rows=moveInteractions(m,registry).filter(r=>['Attacker','Either'].includes(r.role)&&has(r.name));
 const notes=[], bonuses=[]; const type=clean(m.type), damaging=['physical','special'].includes(clean(m.category)), tags=new Set(m.tags||[]), info=moveConditions(m);
 const ordinary=damaging&&!tags.has('ohko')&&!tags.has('z-move')&&!info.fixed;
 const direct=new Set(['Sharpness','Mighty Horn','Impale','Punk Rock','Tough Claws','Strong Jaw','Iron Fist','Mega Launcher','Reckless','Sheer Force']);
 if(ordinary) for(const r of rows) { const match=r.effect.match(/^×(\d+(?:\.\d+)?) damage/); if(match&&direct.has(r.name)) bonuses.push({name:r.name,value:Number(match[1])}); }
 if(ordinary&&has('Technician')&&rows.some(r=>r.name==='Technician')&&!info.variable&&typeof m.power==='number'&&m.power>0&&m.power<=60) bonuses.push({name:'Technician',value:1.5});
 if(ordinary) {
 for(const [n,t] of [['Overgrow','grass'],['Blaze','fire'],['Torrent','water'],['Swarm','bug']]) if(has(n)&&type===t) notes.push(n+': ×1.5 at or below one-third HP.');
 if(has('Tinted Lens')) notes.push('Tinted Lens: doubles resisted damage; target typing required.');
 if(has('Sniper')) notes.push('Sniper: critical hits deal ×2.25 rather than ×1.5; critical immunity still applies.');
 for(const [n,t] of [['Aerilate','Flying'],['Pixilate','Fairy'],['Refrigerate','Ice'],['Galvanize','Electric'],['Dragonize','Dragon']]) if(has(n)&&type==='normal') notes.push(n+': eligible Normal move becomes '+t+'; consult registry for bonus and exceptions.');
 }
 if(rows.some(r=>r.name==='Sheer Force')&&rows.some(r=>r.name==='Serene Grace')) notes.push('Conflict: Sheer Force removes eligible secondary effects; Serene Grace cannot double a removed effect.');
 if(has('Long Reach')&&tags.has('contact')) {const i=bonuses.findIndex(b=>b.name==='Tough Claws');if(i>=0)bonuses.splice(i,1);notes.push('Contact-dependent interactions require resolution with Long Reach; combined multiplier withheld.');}
 const uncertain=has('Long Reach')&&tags.has('contact');
 return {rows,notes,bonuses,multiplier:uncertain?null:additiveOffense(bonuses.map(b=>b.value)),unknown:slots.filter(n=>!known.includes(n))};
}

// Independent descriptive dimensions, not a competitive viability score.
export function analyzeMove(m, main, passive, registry, stats, types=[]) {
 const x=synergy(m,main,passive,registry), category=clean(m.category), name=clean(m.name);
 const tags=new Set(m.tags||[]), info=moveConditions(m), groups=[];
 const damaging=['physical','special'].includes(category);
 if(x.bonuses.length && x.multiplier!==null) groups.push('Direct offensive bonus');
 if(x.notes.length || x.rows.some(r=>!x.bonuses.some(b=>b.name===r.name))) groups.push('Conditional / other ability interaction');
 if(category==='status') groups.push('Utility / status');
 const unusual=info.fixed||tags.has('ohko')||tags.has('z-move')||['body press','foul play','psyshock','psystrike','secret sword'].includes(name)||category==='adaptive';
 if(unusual) groups.push('Special damage mechanics — review');
 else if(damaging && Array.isArray(stats) && Number.isFinite(stats[1]) && Number.isFinite(stats[3])) {
  const own=stats[category==='physical'?1:3], other=stats[category==='physical'?3:1];
  groups.push(own>=other*1.2?'Stronger offensive stat':other>=own*1.2?'Weaker offensive stat':'Comparable offensive stats');
 }
 if(damaging && Array.isArray(types) && types.some(t=>clean(t)===clean(m.type))) groups.push('Native STAB type');
 if(!groups.length) groups.push('Other / not classified');
 return {...x,groups};
}

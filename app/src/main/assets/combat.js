// Uses the game's own existing UI handlers; does not construct combat packets.
const operation = arguments[0], input = arguments[1] || {};
const norm = s => String(s || '').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[_\s]+/g,' ').trim();
const kaliteliProzio = data => {
    const meta=artifactMeta(data?.id ?? data?.item_id ?? data?.itemId);
    const signature=norm([data?.title,data?.name,data?.picture,data?.image,data?.pic,meta.title,meta.image].filter(Boolean).join(' '));
    return /(?:^|\s)(?:prozio|sentrido)(?:\s|$)/.test(signature);
};
const wanted = input.target || {name:'Decrepit Skeleton',level:2,sk:'1014',ids:['157']};
function matchesWanted(o, target) {
    if (!o || o.type!=='bot' || !target || norm(o.name)!==norm(target.name) || Number(o.level)!==Number(target.level)) return false;
    if (target.sk!==undefined && target.sk!==null && o.sk!==undefined && o.sk!==null && String(o.sk)!==String(target.sk)) return false;
    if (Array.isArray(target.ids) && target.ids.length) {
        const allowed=new Set(target.ids.map(String));
        if (!allowed.has(String(o.id)) && !allowed.has(String(o.artikul_id))) return false;
    }
    return true;
}
function targetMatch(o) {
    const wantedTargets=Array.isArray(wanted.targets)&&wanted.targets.length?wanted.targets:[wanted];
    return wantedTargets.some(target=>matchesWanted(o,target));
}
function matchedTarget(o) {
    const wantedTargets=Array.isArray(wanted.targets)&&wanted.targets.length?wanted.targets:[wanted];
    return wantedTargets.find(target=>matchesWanted(o,target))||null;
}
const frames = [],seenFrames=new Set();
function walk(w, depth) {
    if (depth > 8 || !w || seenFrames.has(w)) return;
    try {
        if (!/(?:^|\.)(?:warofdragons\.com|dwar\.com)$/i.test(w.location.hostname)) return;
        seenFrames.add(w);
        frames.push(w);
        for (let i=0; i<w.frames.length; i++) walk(w.frames[i], depth+1);
    } catch (_) {}
}
walk(window, 0);
try{walk(window.top,0)}catch(_){}
try{if(typeof window._top==='function')walk(window._top(),0)}catch(_){}
function memberPanelModel() {
    for(const w of frames){const model=w.canvas?.app?.mem?.model;if(model?.persById)return model}
    return null;
}
function regionInfo() {
    const nameKeys=['LOCATION_NAME','locationName','location_name','locName','loc_name','regionName','region_name','areaName','area_name','placeName','place_name','title','name'];
    const idKeys=['LOCATION_ID','locationId','location_id','locId','loc_id','regionId','region_id','areaId','area_id'];
    for (const w of frames) {
        const app=w.canvas?.app;
        const location=app?.location?.model;
        const town=location?.OBJ_TOWN||location?.CfgArea?.town;
        const exactName=town?.title||town?.name;
        const exactId=town?.area_id||town?.id||location?.CfgArea?.town?.area_id;
        if(typeof exactName==='string'&&exactName.trim())return {name:exactName.trim(),id:exactId==null?'':String(exactId)};
        try {
            const configured=JSON.parse(location?.par?.area_conf_json||'{}')?.town;
            if(typeof configured?.title==='string'&&configured.title.trim())return {name:configured.title.trim(),id:configured.area_id==null?'':String(configured.area_id)};
        } catch (_) {}
        const holders=[app?.location?.model,app?.hunt?.model,app?.avatar?.model,app?.topMenu?.model].filter(Boolean);
        for (const holder of holders) {
            let name='',id='';
            for (const key of nameKeys) {const value=holder?.[key];if(typeof value==='string'&&value.trim()&&!/^https?:/i.test(value)){name=value.trim();break;}}
            for (const key of idKeys) {const value=holder?.[key];if(value!==undefined&&value!==null&&String(value).trim()){id=String(value);break;}}
            if (name && name.length<100) return {name,id};
        }
        try {
            const nodes=[...w.document.querySelectorAll('[id*="location" i],[class*="location" i],[id*="place" i],[class*="place" i]')];
            const text=nodes.map(el=>String(el.innerText||el.textContent||'').trim()).find(s=>s&&s.length<80&&elVisible(s));
            if(text)return {name:text,id:''};
        } catch (_) {}
    }
    return {name:'Bilinmeyen Bölge',id:''};
}
function elVisible(text){return !!text&&!/^(location|place)$/i.test(text);}
function find(kind) {
    for (const w of frames) {
        const c=w.canvas, feature=c?.app?.[kind], m=feature?.model;
        if (!m) continue;
        if (kind==='hunt' && m.farm?.baseLnk) return {w,c,m,main:{view:m.farm.baseLnk}};
        const method={battle:'handlerAttack',leftMenu:'battleActionHandler',rightMenu:'switchClickHandler',location:'buildResurect',topMenu:'executeMenuId'}[kind];
        const usable=o=>{try{return !!o&&typeof o==='object'&&o.model===m&&!!o.view&&
            (typeof o[method]==='function'||(kind!=='battle'&&typeof o.view?.[method]==='function'))}catch(_){return false}};
        // Game versions keep controller references in different event wrappers.
        const queue=[feature,m,c?.EventManager?.events,c?.EventManager?._events];
        const seen=new Set();let checked=0;
        while(queue.length&&checked<1200){
            const item=queue.shift();if(!item||typeof item!=='object'||seen.has(item))continue;
            seen.add(item);checked++;
            try{if(usable(item))return {w,c,m,main:item};}catch(_){}
            let vals;try{vals=Array.isArray(item)?item:Object.values(item)}catch(_){continue}
            for(const value of vals.slice(0,150)){
                if(!value||typeof value!=='object'||seen.has(value))continue;
                if(value===w||value===w.document||value===c||value===c?.app)continue;
                if(value.nodeType||value instanceof ArrayBuffer||ArrayBuffer.isView(value))continue;
                queue.push(value);
            }
        }
    }
    return null;
}
const hunt=find('hunt'), battle=find('battle'), left=find('leftMenu'), menu=find('topMenu'), locationView=find('location'), right=find('rightMenu');
function ensurePvpEffectCapture() {
    if(!battle?.main || battle.main.__dcbPvpEffectCapture)return;
    const original=battle.main.sendData;
    if(typeof original!=='function')return;
    battle.main.__dcbPvpEffectCapture=true;
    battle.main.sendData=function(kind,data){
        try{
            if(String(kind)==='mem'&&String(data||'').startsWith('pers_bafs@')){
                const raw=String(data).slice('pers_bafs@'.length),parts=raw.split('|'),id=String(parts[0]||''),effects=[];
                for(const packed of parts.slice(2)){if(!packed)continue;const row=packed.split(';');effects.push({id:String(row[0]||''),image:String(row[1]||''),count:Number(row[2])||0,title:String(row[3]||''),expires:Number(row[4])||0,turnsLeft:Number(row[5])||0})}
                window.__dcbPvpEffectCache=window.__dcbPvpEffectCache||{};
                window.__dcbPvpEffectCache[id]={at:Date.now(),delta:Number(parts[1])||0,effects,pendingUntil:0};
            }
        }catch(_){}
        return original.apply(this,arguments);
    };
}
function regionHealth() {
    for (const w of frames) {
        const avatar=w.canvas?.app?.avatar?.model;
        const user=w.canvas?.app?.user?.model;
        for (const [holder,currentKey,maxKey] of [
            [avatar,'hpCur','hpMax'],[avatar,'hp','hpMax'],
            [user,'curHP','myHPmax'],[user,'myHP','myHPmax']
        ]) {
            const hp=Number(holder?.[currentKey]),maxHp=Number(holder?.[maxKey]);
            if (Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp>0 && hp>=0 && hp<=maxHp*1.05)
                return {hp,maxHp,source:'avatar/'+currentKey+'/'+maxKey};
        }
    }
    const holders=[locationView?.m,locationView?.main?.view,left?.m,left?.main?.view,right?.m,menu?.m].filter(Boolean);
    const pairs=[
        ['USER_HP','USER_MAX_HP'],['USER_HP','USER_HP_MAX'],['USER_LIFE','USER_MAX_LIFE'],['USER_LIFE','USER_LIFE_MAX'],
        ['persHp','persHpMax'],['userHp','userHpMax'],['hp','maxHp'],['hp','hpMax'],['life','maxLife'],['health','maxHealth']
    ];
    for (const holder of holders) {
        for (const [currentKey,maxKey] of pairs) {
            const hp=Number(holder?.[currentKey]),maxHp=Number(holder?.[maxKey]);
            if (Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp>0 && hp>=0 && hp<=maxHp*1.05)
                return {hp,maxHp,source:currentKey+'/'+maxKey};
        }
    }
    return null;
}
function captcha() {
    // Doğrulama denetimi yalnız kaynak toplama köprüsünde yapılır.
    // Saldırı akışı gizli oyun nesneleri yüzünden durmamalıdır.
    return false;
}
function artifactMeta(id) {
    const key='AA_'+String(id||'');
    for (const w of frames) {
        try {
            const candidates=[w.COMMON_DATA?.[key],w.art_alt?.[key],w.items_alt?.[key]];
            for (const row of candidates) {
                if (!row || typeof row!=='object') continue;
                return {
                    title:String(row.title||row.name||row.alt||''),
                    image:String(row.image||row.picture||row.pic||row.icon||''),
                    artikulId:String(row.artikul_id||row.artikulId||row.artikul||'')
                };
            }
        } catch (_) {}
    }
    return {title:'',image:'',artikulId:''};
}
function slotRows() {
    if (!left) return [];
    return Object.values(left.m.items || {}).filter(Boolean).map(d => {
        let ui=null;
        const sourceId=d.id ?? d.item_id ?? d.itemId;
        for (const row of left.main.view.list?.items || []) {
            for (const item of row.items || []) {
                const uiId=item.data?.id ?? item.data?.item_id ?? item.data?.itemId;
                if (String(uiId)===String(sourceId) && typeof item.clickHandler==='function') ui=item;
            }
        }
        const data=ui?.data || {};
        const meta=artifactMeta(sourceId ?? data.id ?? data.item_id ?? data.itemId);
        const cd=ui ? Number(ui.cooldown?.progress || 0) : null;
        const cooldownText=String(ui?.cooldownField?.text||'').trim();
        const cooldownRemaining=Number.parseFloat(cooldownText.replace(',','.'))||0;
        const slot=Number(d.slot ?? d.index ?? data.slot ?? data.index);
        const id=String(sourceId ?? data.id ?? data.item_id ?? data.itemId ?? '');
        const count=Number(d.count ?? d.cnt ?? d.quantity ?? d.amount ?? data.count ?? data.cnt ?? data.quantity ?? data.amount ?? 0);
        const image=String(d.image||d.pic||d.pict||d.img||d.icon||data.image||data.pic||data.pict||data.img||data.icon||meta.image||'');
        const title=String(d.title||d.name||d.tooltip||d.tooltipText||d.label||data.title||data.name||data.tooltip||data.tooltipText||data.label||meta.title||'');
        const artikulId=String(d.artikul_id||d.artikulId||data.artikul_id||data.artikulId||meta.artikulId||'');
        const disabled=!!d.disable || !!d.disabled || !!ui?.disabled;
        return {slot,id,count,image,title,artikulId,disabled,cooldown:cd,cooldownText,cooldownRemaining,cooldownActive:cd>0||cooldownRemaining>0,
            ready:!!ui && !!left.m.inBattle && !disabled && cd<=0 && cooldownRemaining<=0 && count>0};
    });
}
function rightPocketRows() {
    const renderers=right?.main?.view?.itemsPanel?.list?.items;
    if(!Array.isArray(renderers))return [];
    return renderers.map((renderer,index)=>{
        const data=renderer?.data;
        if(!data)return null;
        const meta=artifactMeta(data.id ?? data.item_id ?? data.itemId);
        const title=String(data.title||data.name||meta.title||'');
        const image=String(data.picture||data.image||data.pic||meta.image||'');
        const count=Number(data.cnt??data.count??data.quantity??0);
        return {slot:Number(data.slot_num??data.slot??index+1),index,id:String(data.id??data.item_id??data.itemId??''),
            title,image,count:Number.isFinite(count)?count:0,timeExpire:Number(data.time_expire)||0,
            artikulId:String(data.artikul_id||data.artikulId||meta.artikulId||''),isProzio:kaliteliProzio({...data,title,image})};
    }).filter(Boolean);
}
function eventRemainingSeconds(text) {
    const value=norm(text).replace(/,/g,'.');
    let seconds=0,matched=false,match;
    const units=[
        [/([0-9]+(?:\.[0-9]+)?)\s*(?:d|day|days|gun|gün)\b/g,86400],
        [/([0-9]+(?:\.[0-9]+)?)\s*(?:h|hr|hrs|hour|hours|sa|saat)\b/g,3600],
        [/([0-9]+(?:\.[0-9]+)?)\s*(?:m|min|mins|minute|minutes|dk|dakika)\b/g,60],
        [/([0-9]+(?:\.[0-9]+)?)\s*(?:s|sec|secs|second|seconds|sn|saniye)\b/g,1]
    ];
    for(const [pattern,multiplier] of units){while((match=pattern.exec(value))){seconds+=Number(match[1])*multiplier;matched=true}}
    if(!matched&&/^\d{1,2}:\d{2}(?::\d{2})?$/.test(value)){const parts=value.split(':').map(Number);seconds=parts.length===3?parts[0]*3600+parts[1]*60+parts[2]:parts[0]*60+parts[1];matched=true}
    return matched?Math.max(0,Math.round(seconds)):null;
}
function eventDebugSnapshot(){
    const output=[];
    for(const w of frames){
        try{
            const doc=w.document;
            output.push({
                url:String(w.location?.href||''),
                title:String(doc.title||''),
                body:String(doc.body?.innerText||doc.body?.textContent||'').replace(/\s+/g,' ').slice(0,6000),
                tables:[...doc.querySelectorAll('table')].slice(0,20).map(table=>[...table.querySelectorAll('tr')].slice(0,25).map(row=>[...row.querySelectorAll('th,td')].map(cell=>String(cell.innerText||cell.textContent||'').replace(/\s+/g,' ').trim()).filter(Boolean))),
                controls:[...doc.querySelectorAll('a,button,input[type="button"],input[type="submit"],[onclick]')].filter(el=>el.getClientRects().length).slice(0,200).map(el=>String(el.innerText||el.value||el.textContent||el.title||'').replace(/\s+/g,' ').trim()).filter(Boolean)
            });
        }catch(_){}
    }
    return output;
}
function eventPageSnapshot(openMyEvents=false) {
    for(const w of frames){
        try{
            const doc=w.document,bodyText=norm(doc.body?.innerText||doc.body?.textContent||'');
            if(!bodyText.includes('remaining')&&!bodyText.includes('kalan'))continue;
            const controls=[...doc.querySelectorAll('a,button,input[type="button"],input[type="submit"],[onclick]')].filter(el=>el.getClientRects().length);
            const eventsListButton=controls.find(el=>/^(?:events list|olaylar listesi|etkinlik listesi)$/.test(norm(el.innerText||el.value||el.textContent)));
            const myEventsButton=controls.find(el=>/^(?:my events|benim olaylarim|olaylarim|etkinliklerim)$/.test(norm(el.innerText||el.value||el.textContent)));
            if(openMyEvents&&myEventsButton&&!eventsListButton){myEventsButton.click();return {wait:true,openedMy:true}}
            const tables=[...doc.querySelectorAll('table')];
            for(const table of tables){
                const rows=[...table.querySelectorAll('tr')];
                let header=null,headerIndex=-1;
                for(let index=0;index<rows.length;index++){
                    const cells=[...rows[index].querySelectorAll('th,td')],labels=cells.map(cell=>norm(cell.innerText||cell.textContent||''));
                    if(labels.some(label=>label.includes('remaining')||label.includes('kalan'))){header=labels;headerIndex=index;break}
                }
                if(!header)continue;
                const remainingIndex=header.findIndex(label=>label.includes('remaining')||label.includes('kalan'));
                const difficultyIndex=header.findIndex(label=>label.includes('difficulty')||label.includes('zorluk'));
                const monitorIndex=header.findIndex(label=>label.includes('monitor')||label.includes('takip'));
                const nameIndex=header.findIndex(label=>label.includes('event')||label.includes('name')||label.includes('title')||label.includes('olay')||label.includes('etkinlik'));
                const result=[];
                for(const row of rows.slice(headerIndex+1)){
                    const cells=[...row.querySelectorAll('td')];if(!cells.length||remainingIndex<0||!cells[remainingIndex])continue;
                    const remainingText=String(cells[remainingIndex].innerText||cells[remainingIndex].textContent||'').replace(/\s+/g,' ').trim();
                    const remainingSec=eventRemainingSeconds(remainingText);if(remainingSec===null)continue;
                    const difficulty=difficultyIndex>=0?String(cells[difficultyIndex]?.innerText||cells[difficultyIndex]?.textContent||'').replace(/\s+/g,' ').trim():'';
                    let name=nameIndex>=0?String(cells[nameIndex]?.innerText||cells[nameIndex]?.textContent||'').replace(/\s+/g,' ').trim():'';
                    if(!name){const excluded=new Set([remainingIndex,difficultyIndex,monitorIndex]);name=cells.map((cell,index)=>excluded.has(index)?'':String(cell.innerText||cell.textContent||'').replace(/\s+/g,' ').trim()).filter(value=>value&&!/^\d+$/.test(value)).sort((a,b)=>b.length-a.length)[0]||''}
                    if(!name)continue;
                    const monitorCell=monitorIndex>=0?cells[monitorIndex]:null,monitorSignature=norm(String(monitorCell?.innerText||monitorCell?.textContent||'')+' '+[...(monitorCell?.querySelectorAll?.('img')||[])].map(img=>String(img.src||'')+' '+String(img.alt||'')+' '+String(img.title||'')).join(' '));
                    result.push({name,difficulty,remainingText,remainingSec,monitored:!!eventsListButton||!!monitorCell?.querySelector?.('img')||/monitor|takip|green|on|yes/.test(monitorSignature)});
                }
                if(result.length)return {ok:true,myEvents:!!eventsListButton,rows:result.filter(row=>row.monitored||!!eventsListButton)};
            }
            if(eventsListButton||myEventsButton)return {wait:true,page:true,myEvents:!!eventsListButton,debug:eventDebugSnapshot()};
        }catch(_){}
    }
    return {wait:true,page:false,debug:eventDebugSnapshot()};
}
function prozioChatEffect() {
    let latest=0;
    for(const w of frames){
        try{
            const nodes=[...w.document.querySelectorAll('[data-ts]')],start=Math.max(0,nodes.length-500);
            for(let index=start;index<nodes.length;index++){
                const node=nodes[index],row=node.closest?.('.cml_spc,tr,div')||node.parentElement;
                const text=norm(row?.innerText||row?.textContent||'');
                if(!/after activating (?:a |an )?(?:prozio|sentrido)/.test(text)||!text.includes('magic aureole'))continue;
                const stamp=Number(node.getAttribute('data-ts'))*1000;
                if(Number.isFinite(stamp))latest=Math.max(latest,stamp);
            }
        }catch(_){}
    }
    const remainingSec=Math.ceil((latest+3600000-Date.now())/1000);
    return latest>0&&remainingSec>0?{key:'chat:magic-aureole',id:'',title:'Magic Aureole',image:'',remainingSec,timeLeft:'',frozen:false,delAfterFight:false,source:'chat-activation'}:null;
}
function livePlayerEffects() {
    let known=false;
    const collected=new Map();
    for(const w of frames){
        const sources=[];
        try{sources.push(w.temp_effects)}catch(_){}
        try{sources.push(w.frames?.main_frame?.temp_effects)}catch(_){}
        try{sources.push(w.top?.frames?.main_frame?.temp_effects)}catch(_){}
        try{if(typeof w._top==='function')sources.push(w._top()?.frames?.main_frame?.temp_effects)}catch(_){}
        for(const source of sources){
          if(!source||typeof source!=='object')continue;
          known=true;
          for(const [key,effect] of Object.entries(source)){
            if(!effect||typeof effect!=='object')continue;
            const title=String(effect.title||effect.name||effect.label||effect.tooltip||effect.alt||'');
            const image=String(effect.image||effect.picture||effect.pic||effect.icon||effect.pict||'');
            const id=String(effect.id??effect.effect_id??effect.effectId??effect.artikul_id??effect.artikulId??'');
            const remainingSec=Math.max(0,Number(effect.time_left_sec)||0);
            const row={key:String(key),id,title,image,remainingSec,timeLeft:String(effect.time_left||''),
                frozen:!!effect.frozen,delAfterFight:!!effect.del_after_fight};
            const signature=id||norm(title+' '+image)||String(key);
            const previous=collected.get(signature);
            if(!previous||remainingSec>previous.remainingSec)collected.set(signature,row);
          }
        }
    }
    const rows=[...collected.values()];
    const prozio=rows.find(row=>{
        const signature=norm(row.title+' '+row.image+' '+row.id+' '+row.key);
        return /(?:^|\s)(?:prozio|sentrido)(?:\s|$)|magic aureole|(?:^|\s)489[2-9](?:\s|$)/.test(signature);
    })||prozioChatEffect();
    return {known:known||!!prozio,rows,prozio};
}
function kroffdorBreathLogCount() {
    let count=0;
    for(const w of frames){
        try{
            if(!/cht_iframe\.php/i.test(String(w.location.pathname||''))||!/(?:^|[?&])mode=log(?:&|$)/i.test(String(w.location.search||'')))continue;
            const rows=[...w.document.querySelectorAll('tr')];
            const current=rows.filter(row=>/kroff?dor\s+breath/i.test(String(row.innerText||row.textContent||'')));
            count=Math.max(count,current.length);
        }catch(_){}
    }
    return count;
}
function potionKind(row) {
    const signature=norm([row?.title,row?.image,row?.artikulId,row?.id].filter(Boolean).join(' '));
    if(/(?:^|\s)(?:giant|dev)(?:\s|$)|giant potion|potion of giant/.test(signature))return 'giant';
    if(/vampire|vampir/.test(signature))return 'vampire';
    if(/blood|kan/.test(signature))return 'blood';
    if(/power|guc|güç/.test(signature))return 'power';
    if(/health|hayat|can|life potion|potion of life/.test(signature))return 'health';
    return '';
}
function potionScanRows() {
    const collected=new Map(), diagnostics={frames:frames.length,images:0,candidates:0,matched:0,hosts:[]};
    const addCandidate=(node,w)=>{
        if(!node)return;
        const img=node.matches?.('img')?node:node.querySelector?.('img');
        const src=String(img?.getAttribute?.('src')||img?.src||'');
        const signatureId=String(src.match(/(?:^|[\\/_-])AA[_-]?(\\d+)(?:\\D|$)/i)?.[1]||'');
        let id=String(node.dataset?.id||node.getAttribute?.('aid')||node.getAttribute?.('data-item-id')||node.id||'').replace(/^AA[_-]?/i,'');
        if(!/^\\d+$/.test(id))id=signatureId;
        if(!id)return;
        diagnostics.candidates++;
        const meta=artifactMeta(id);
        let holder=node;
        for(let depth=0;depth<5&&holder?.parentElement;depth++){
            const txt=String(holder.innerText||holder.textContent||'').replace(/\\s+/g,' ').trim();
            if(txt.length>0&&txt.length<180)break;
            holder=holder.parentElement;
        }
        const title=String(node.dataset?.title||node.getAttribute?.('title')||node.title||
            img?.getAttribute?.('alt')||img?.getAttribute?.('title')||holder?.getAttribute?.('title')||
            holder?.dataset?.title||meta.title||'');
        const image=src||String(meta.image||'');
        const art=String(node.dataset?.artikulId||node.getAttribute?.('artikul_id')||meta.artikulId||'');
        const text=String(holder?.innerText||holder?.textContent||'').replace(/\\s+/g,' ').trim();
        const countText=String(node.querySelector?.('.artifact-slot-qnt')?.textContent||
            holder?.querySelector?.('.artifact-slot-qnt')?.textContent||node.dataset?.count||'');
        const count=Number(countText.replace(/\\D/g,''))||1;
        const row={id,artikulId:art,title:title||text.slice(0,120),image,count};
        const kind=potionKind(row);
        if(kind){collected.set(id,{...row,kind});diagnostics.matched++;}
    };
    for(const w of frames){
        try{
            diagnostics.hosts.push(String(w.location?.hostname||''));
            const doc=w.document;
            const imgs=[...doc.querySelectorAll('img')];
            diagnostics.images+=imgs.length;
            const seen=new Set();
            for(const img of imgs){
                let node=img;
                for(let depth=0;depth<5&&node;depth++,node=node.parentElement){
                    if(seen.has(node))continue;
                    seen.add(node);
                    const sig=[node.id,node.getAttribute?.('aid'),node.dataset?.id,img.getAttribute?.('src')].join(' ');
                    if(/AA[_-]?\\d+/i.test(sig))addCandidate(node,w);
                }
            }
            for(const node of doc.querySelectorAll('[id*="AA_"],[id*="AA-"],[aid],[data-item-id],li.item')){
                if(seen.has(node))continue;
                seen.add(node);addCandidate(node,w);
            }
        }catch(_){}
    }
    // Some client versions expose the selected Battle Effects list directly.
    for(const row of battleEffectRows()){
        const kind=potionKind(row);
        if(kind&&!collected.has(String(row.id))){collected.set(String(row.id),{...row,kind});diagnostics.matched++;}
    }
    const rows=[...collected.values()];
    return {rows,diagnostics};
}
function battleEffectRows() {
    for (const w of frames) {
        try {
            const list=w.document.querySelector('#item_list_sub_2');
            if(!list)continue;
            return [...list.querySelectorAll(':scope > li.item')].map(li=>{
                const image=li.querySelector('img');
                const id=String(li.dataset.id||li.getAttribute('aid')||li.id||'').replace(/^AA_/,''),meta=artifactMeta(id);
                return {
                    id,
                    artikulId:String(li.dataset.artikulId||li.getAttribute('artikul_id')||meta.artikulId||''),
                    title:String(li.dataset.title||li.title||meta.title||''),
                    image:String(image?.src||meta.image||''),
                    count:Number(String(li.querySelector('.artifact-slot-qnt')?.textContent||'1').replace(/\D/g,''))||1,
                    itemKind:String(li.dataset.kind||''),quality:String(li.dataset.quality||''),ttl:Number(li.dataset.ttl||0)
                };
            });
        } catch (_) {}
    }
    return [];
}
function pvpPoisonTargets() {
    if (!battle) return [];
    ensurePvpEffectCapture();
    const m=battle.m, panel=memberPanelModel(), deadStatus=Number(battle.c?.app?.battle?.Const?.STATUS_DEAD ?? 2);
    return Object.entries(m.memDat||{}).map(([id,row])=>({id:String(id),row})).filter(({id,row})=>{
        if(!row || id===String(m.persId) || Number(row.team)===Number(m.persTeam))return false;
        const name=norm(row.nick||row.name||'');
        return Number(row.status)!==deadStatus && Number(row.level)>=16 && (name.includes('invisible')||name.includes('niewidka'));
    }).map(({id,row})=>{
        const cache=window.__dcbPvpEffectCache?.[id],effects=Array.isArray(cache?.effects)?cache.effects:[],panelRow=panel?.persById?.[id];
        const poisonActive=effects.some(effect=>{
            const signature=norm(String(effect.title||'')+' '+String(effect.image||''));
            const secondsLeft=Number(effect.expires)>0?Number(effect.expires)-Date.now()/1000-Number(cache?.delta||0):null;
            const unexpired=secondsLeft===null?Number(effect.turnsLeft)>0:secondsLeft>0;
            return Number(effect.count)>0&&unexpired&&/special.{0,18}poison|ozel.{0,24}zehir|scroll poison/.test(signature);
        });
        const hpRatio=Number(panelRow?.hpRatio),mpRatio=Number(panelRow?.mpRatio),hasDualBars=hpRatio>0&&mpRatio>0;
        const effectCount=effects.length,effectStacks=effects.reduce((sum,effect)=>sum+Math.max(1,Number(effect.count)||0),0);
        return {id,name:String(row.nick||row.name||''),level:Number(row.level)||0,status:Number(row.status),poisonActive,effectsKnown:!!cache,effectsAge:cache?Date.now()-Number(cache.at||0):null,pendingUntil:Number(cache?.pendingUntil)||0,hasDualBars,hpRatio:Number.isFinite(hpRatio)?hpRatio:null,mpRatio:Number.isFinite(mpRatio)?mpRatio:null,effectCount,effectStacks};
      })
      .sort((a,b)=>(a.level===20?0:1)-(b.level===20?0:1)||(b.hasDualBars?1:0)-(a.hasDualBars?1:0)||b.effectCount-a.effectCount||b.effectStacks-a.effectStacks||(b.level>15?b.level:0)-(a.level>15?a.level:0)||a.id.localeCompare(b.id));
}
function pvpManualTargets() {
    if(!battle)return [];
    const m=battle.m,deadStatus=Number(battle.c?.app?.battle?.Const?.STATUS_DEAD ?? 2);
    return Object.entries(m.memDat||{}).map(([id,row])=>({id:String(id),row})).filter(({id,row})=>row&&id!==String(m.persId)&&Number(row.team)!==Number(m.persTeam)&&Number(row.status)!==deadStatus).map(({id,row})=>({id,name:String(row.nick||row.name||''),level:Number(row.level)||0,status:Number(row.status)}));
}
function specialPoisonRow() {
    return slotRows().find(row=>{
        const signature=norm(String(row.title||'')+' '+String(row.image||'')+' '+String(row.artikulId||''));
        return /special.{0,18}poison|ozel.{0,24}zehir|scroll poison/.test(signature) && Number(row.count)>0;
    })||null;
}
function targetRows() {
    if (!hunt) return [];
    const v=hunt.main.view, left=Number(v.scr_horz?.current)||0, top=Number(v.scr_vert?.current)||0;
    const width=Number(v.fld_visible_WI),height=Number(v.fld_visible_HE);
    return Object.values(hunt.m.Objects || {}).filter(targetMatch).map(o=>{
        const matched=matchedTarget(o);
        return {
            id:String(o.id),name:o.name,level:Number(o.level),sk:String(o.sk||''),targetKey:String(matched?.key||''),x:Number(o.x),y:Number(o.y),
            busy:Number(o.fight_id||0)!==0,hidden:Number(o.hidden||0)!==0,rendered:!!o.mc?.parent,
            rendered:!!o.mc?.parent && (typeof o.mc.inFocus!=='function' || !!o.mc.circle),
            visible:!!o.mc?.parent && Number(o.x)>=left && Number(o.x)<=left+width &&
                Number(o.y)>=top && Number(o.y)<=top+height};
    });
}
function busyCancelButton() {
    const warnings=['zaten savasta olan bir yaratiga saldirmaya','already in combat','monster that is already in combat'];
    const isWarning=text=>warnings.some(warning=>norm(text).includes(warning));
    for (const w of frames) {
        for (const el of w.document.querySelectorAll('button,input[type="button"],a,[onclick]')) {
            if (!['iptal','cancel'].includes(norm(el.innerText || el.value || el.textContent)) || !el.getClientRects().length) continue;
            let box=el.parentElement;
            for (let n=0;box && n<6;n++,box=box.parentElement) {
                if (box===w.document.body) break;
                if (isWarning(box.innerText || box.textContent)) return el;
            }
        }
    }
    const roots=[hunt?.main?.view?.popup,battle?.main?.view?.messagePopup,battle?.main?.view?.confirmPopup,battle?.main?.view?.popup];
    for(const root of roots.filter(Boolean)){
      try {
        const seen=new Set(),rows=[];let nodes=0;
        const walk=(value,key='',depth=0)=>{if(!value||typeof value!=='object'||seen.has(value)||depth>8||nodes++>2500)return;seen.add(value);rows.push({value,key});if(Array.isArray(value.children))for(const child of value.children)walk(child,'child',depth+1);for(const [name,child] of Object.entries(value)){if(['parent','transform','worldTransform','localTransform','texture','baseTexture','renderer','stage'].includes(name))continue;if(child&&typeof child==='object')walk(child,name,depth+1)}};
        walk(root);
        const text=rows.map(({value})=>String(value.text||value.label||value.title||value.caption||'')).join(' ');
        if(!isWarning(text))continue;
        let candidate=rows.find(({value,key})=>{
            const label=norm(String(value.text||value.label||value.title||value.caption||''));
            return ['iptal','cancel'].includes(label)||/(?:^|_)(?:cancel|no|negative)(?:button|btn)?$/i.test(key)||/(?:cancel|no)button/i.test(key);
        })?.value;
        if(!candidate)continue;
        for(let n=0;n<5&&candidate.parent&&!candidate.interactive&&typeof candidate.clickHandler!=='function'&&typeof candidate.onClick!=='function';n++)candidate=candidate.parent;
        return {click:()=>{if(typeof candidate.clickHandler==='function')return candidate.clickHandler();if(typeof candidate.onClick==='function')return candidate.onClick();const c=battle?.c||hunt?.c||frames.find(w=>w.canvas?.EventManager&&w.canvas?.ui?.ButtonEvent)?.canvas;if(c?.EventManager&&c?.ui?.ButtonEvent)return c.EventManager.dispatchEvent(c.ui.ButtonEvent.EVENT_CLICK,candidate);if(typeof candidate.emit==='function')return candidate.emit('pointertap')}};
      } catch(_) {}
    }
    return null;
}
function shadowCallButton() {
    const popup=battle?.main?.view?.messagePopup;
    const popupText=norm(String(popup?.middleLabel?.text||popup?.middleLabel?._text||''));
    if(popup?.parent && popupText.includes('call shadow to battle') && typeof popup.acceptHandler==='function')
        return {click:()=>popup.acceptHandler(),exact:true};
    const isShadowPrompt=text=>{const value=norm(text);return value.includes('call shadow to battle')||(value.includes('shadow')&&value.includes('battle'))};
    for (const w of frames) {
        try {
            for (const el of w.document.querySelectorAll('button,input[type="button"],input[type="submit"],a,[onclick]')) {
                if (norm(el.innerText||el.value||el.textContent)!=='call' || !el.getClientRects().length) continue;
                let box=el.parentElement;
                for(let n=0;box&&n<7;n++,box=box.parentElement){if(isShadowPrompt(box.innerText||box.textContent))return {click:()=>el.click()}}
            }
        } catch (_) {}
    }
    const roots=[battle?.main?.view?.messagePopup,battle?.main?.view?.confirmPopup,battle?.main?.view?.popup,battle?.main?.view?.mainPopup];
    for(const root of roots.filter(Boolean)){
      try {
        const seen=new Set(),rows=[];let nodes=0;
        const walk=(value,key='',depth=0)=>{if(!value||typeof value!=='object'||seen.has(value)||depth>9||nodes++>3000)return;seen.add(value);rows.push({value,key});if(Array.isArray(value.children))for(const child of value.children)walk(child,'child',depth+1);for(const [name,child] of Object.entries(value)){if(['parent','transform','worldTransform','localTransform','texture','baseTexture','renderer','stage'].includes(name))continue;if(child&&typeof child==='object')walk(child,name,depth+1)}};
        walk(root);
        const allText=rows.map(({value})=>String(value.text||value.label||value.title||value.caption||value.value||'')).join(' ');
        if(!isShadowPrompt(allText))continue;
        let candidate=rows.find(({value,key})=>{const label=norm(String(value.text||value.label||value.title||value.caption||value.value||''));return label==='call'||/(?:^|_)(?:call|yes|ok|positive)(?:button|btn)?$/i.test(key)||/(?:call|yes|positive)button/i.test(key)})?.value;
        if(!candidate)continue;
        for(let n=0;n<6&&candidate.parent&&!candidate.interactive&&typeof candidate.clickHandler!=='function'&&typeof candidate.onClick!=='function';n++)candidate=candidate.parent;
        return {click:()=>{if(typeof candidate.clickHandler==='function')return candidate.clickHandler();if(typeof candidate.onClick==='function')return candidate.onClick();if(battle?.c?.EventManager&&battle?.c?.ui?.ButtonEvent)return battle.c.EventManager.dispatchEvent(battle.c.ui.ButtonEvent.EVENT_CLICK,candidate);if(typeof candidate.emit==='function')return candidate.emit('pointertap')}};
      } catch(_) {}
    }
    return null;
}
function playerStats() {
    for (const w of frames) {
        const m=w.canvas?.app?.avatar?.model;
        if (!m || m.exp===undefined) continue;
        return {exp:Number(m.exp)||0,valor:Number(m.valor)||0,level:Number(m.level)||0,
            bronze:Number(m.bronze)||0,silver:Number(m.silver)||0,gold:Number(m.gold)||0,
            crystal:Number(m.crystal)||0,rubin:Number(m.rubin)||0};
    }
    return null;
}
function state() {
    const s={kind:'login',paused:!!window.__hainPaused,captcha:captcha(),slots:slotRows(),targets:targetRows(),battle:null,player:playerStats()};
    const item=right?.main.view.itemsPanel?.list?.items?.[1]?.data;
    s.rightItem=item?{id:String(item.id),count:Number(item.cnt),title:String(item.title||''),
        artikulId:String(item.artikul_id||''),nonStackable:kaliteliProzio(item)}:null;
    const pocketRows=rightPocketRows(),effectState=livePlayerEffects();
    s.rightItems=pocketRows;
    s.prozioItem=pocketRows.find(row=>row.isProzio)||null;
    s.playerEffectsKnown=effectState.known;
    s.playerEffects=effectState.rows;
    s.prozioEffect=effectState.prozio;
    const ghostFlag=!!locationView?.m.USER_GHOST;
    if(locationView){
        const popup=locationView.main.view.resurrectWindow;
        const items=(popup?.items||[]).filter(item=>item?.visible!==false&&item?.enabled!==false&&item?.data?.enabled!==false);
        s.resurrection={open:!!popup?.parent,options:items.map(item=>({id:String(item.data?.id??''),title:String(item.data?.title||item.data?.name||''),price:Number(item.data?.price??item.data?.cost??NaN)}))};
    }
    s.health=battle?null:regionHealth();
    const healthDead=!!s.health && Number(s.health.maxHp)>0 && Number(s.health.hp)<=0;
    const resurrectionOpen=!!s.resurrection?.open;
    // USER_GHOST gecislerde kisa sure eski degerini koruyabiliyor. Tek basina olum
    // sayma; gercek can 0 ve dirilme penceresi ayni anda gorulmeli.
    s.ghost=ghostFlag && healthDead && resurrectionOpen;
    s.deathEvidence={ghostFlag,healthDead,resurrectionOpen};
    let scene='';
    for(const w of frames){
        let path='';try{path=String(w.location.pathname||'')}catch(_){}
        if(/\/fight\.php$/i.test(path)){scene='battle';break}
        if(!scene&&/\/hunt\.php$/i.test(path))scene='hunt';
        if(!scene&&/(?:\/location\.php$|\/area\.php$)/i.test(path))scene='region';
    }
    s.scene=scene;
    s.sceneReady=scene==='battle'?!!battle:scene==='hunt'?!!hunt:scene==='region'?!!locationView:true;
    s.restart=!!window.__hainRestart;
    s.busyWarning=!!busyCancelButton();
    if (menu && frames.some(w=>w.canvas?.app?.location?.model)) s.kind='region';
    if (hunt) {
        s.kind='hunt';
        const v=hunt.main.view;
        s.locked=!v.flds_cont?.interactiveChildren || !!v.popup?.parent;
    }
    if (battle) {
        s.kind='battle';
        const {m,main}=battle, v=main.view, p=v.mainPopup;
        const popup=!!p?.parent, result=Number(p?.currentState);
        const resultStates=[
            battle.c?.app?.battle?.Const?.POP_ST_VISCORY,
            battle.c?.app?.battle?.Const?.POP_ST_DEFEAT,
            battle.c?.app?.battle?.Const?.POP_ST_KILLED,
            1,2,3
        ].filter(x=>Number.isFinite(Number(x))).map(Number);
        const victoryPanel=popup && (!!p?.bgVictory?.visible || !!p?.midVictory?.visible);
        const defeatPanel=popup && (!!p?.bgDefeat?.visible || !!p?.midDefeat?.visible);
        const resultExit=popup && !!p?.closeButton?.visible && typeof p?.finishClickHandler==='function';
        const popupText=norm(String(p?.headLabel?.text||'')+' '+String(p?.middleLabel?.text||'')+' '+String(p?.bottomLabel?.text||''));
        const fightEndedError=popup && result===Number(battle.c?.app?.battle?.Const?.POP_ST_ERROR ?? 4) &&
            (popupText.includes('dovus bitti') || popupText.includes('savas bitti'));
        const ended=popup && (resultStates.includes(result) || victoryPanel || defeatPanel || resultExit || fightEndedError);
        const eff=v.effectsP1?.effList;
        const members=Object.values(m.memDat||{}).filter(Boolean);
        const memberHp=row=>Number(row.persHp??row.hp??row.curHp??row.health);
        const activeMembers=members.filter(row=>{const hp=memberHp(row);return !Number.isFinite(hp)||hp>0});
        const enemyCount=activeMembers.filter(row=>Number(row.team)!==Number(m.persTeam)).length;
        const allyCount=activeMembers.filter(row=>Number(row.team)===Number(m.persTeam)).length;
        const enemyMembers=activeMembers.filter(row=>Number(row.team)!==Number(m.persTeam));
        const enemyHpValues=enemyMembers.map(row=>Number(row.persHp??row.hp??row.curHp??row.health)).filter(Number.isFinite);
        const enemyHpKnown=enemyHpValues.length===enemyMembers.length&&enemyMembers.length>0;
        const enemyHp=enemyHpKnown?enemyHpValues.reduce((sum,value)=>sum+Math.max(0,value),0):null;
        const ownMember=m.memDat?.[m.persId];
        const defended=!!ownMember && typeof m.testFlag==='function' &&
            !!m.testFlag(Number(ownMember.persFlags||0),battle.c.app.battle.Const.FS_PF_DEFENDED);
        const spellPanel=v.centerView?.cSpells,magicDot=v.centerView?.cDot;
        const spellSlots=[1,2,3,4,6,7,8,9,10].map(slot=>{
            const renderer=spellPanel?.slots?.[slot],data=m.spells?.[slot]||m.spells?.[String(slot)];
            if(!renderer&&!data)return null;
            const cooldown=!!renderer?.cooldown?.active?.(),cost=Number(data?.mp??data?.mana??0)||0;
            return {slot,title:String(data?.title||data?.name||('Büyü '+slot)),cost,cooldown,
                available:!!renderer&&!spellPanel?.locked,ready:!!renderer&&!spellPanel?.locked&&!cooldown&&Number(m.persMp)>=cost};
        }).filter(Boolean);
        const spellOne=spellSlots.find(row=>row.slot===1)||spellSlots[0]||null;
        const mageMode=typeof main.isInAttackMode==='function'
            ? !main.isInAttackMode()
            : Number(v.centerView?.mode)===Number(battle.c?.app?.battle?.Const?.MODE_SPELLS);
        const spellCost=Number(spellOne?.cost||0);
        const comboView=v.comboView;
        const activeCombo=comboView?.activeCombo || (m.combos||[]).find(row=>String(row?.id)===String(m.activeComboId));
        const comboStep=Number(comboView?.comboStep);
        const comboSequence=String(activeCombo?.seq||'').split('').map(Number).filter(n=>[1,2,3].includes(n));
        const defeatConfirmed=defeatPanel || popupText.includes('yenilgi') || popupText.includes('defeat');
        // Geçici durum kodu veya yükleme penceresi ölüm değildir.
        const dead=Number(m.persHp)<=0 && defeatConfirmed;
        const turnDeadline=Number(v.topTimer?.timeEnd)||0;
        const turnTimerVisible=!!v.topTimer?.visible && turnDeadline>0;
        const pvpTargets=pvpPoisonTargets(),manualTargets=pvpManualTargets(),panelSelectedId=String(memberPanelModel()?.selectedPers||''),battleFocusedId=String(m.persInFocus||''),focusedPvpTarget=manualTargets.find(row=>row.id===panelSelectedId)||manualTargets.find(row=>row.id===battleFocusedId)||null;
        s.battle={id:String(m.fightId),hp:Number(m.persHp),maxHp:Number(m.persHpMax),
            mp:Number(m.persMp),maxMp:Number(m.persMpMax),mageMode,
            dead,ended,result,victoryPanel,defeatPanel,defeatConfirmed,resultExit,fightEndedError,
            enemyCount,allyCount,enemyHpKnown,enemyHp,defended,
            ready:!ended && !!m.centerVisible && !!v.centerView?.visible && !m.animationLock,
            hasSpells:!!m.hasSpells||spellSlots.length>0||!!magicDot?.btIsOn,
            magicButtonReady:!!magicDot&&typeof magicDot.handlerBtnClick==='function'&&magicDot.btIsOn!==false,
            canCast:mageMode && !!spellOne?.ready,
            spellOne,spellSlots,
            kroffdorBreathLogCount:kroffdorBreathLogCount(),
            canAttack:[1,2,3].map(n=>main.checkIsCanAttack(n)),
            comboStep:Number.isInteger(comboStep)&&comboStep>=0?comboStep:null,
            comboSequence,comboId:activeCombo?.id==null?'':String(activeCombo.id),
            attackTime:Number(m.attackTime),turnDeadline,turnTimerVisible,
            turnRemainingMs:turnTimerVisible?Math.max(0,turnDeadline-Date.now()):null,
            pvpPoisonTargets:pvpTargets,focusedPvpTarget,panelSelectedId,battleFocusedId,specialPoison:specialPoisonRow(),
            own:!m.watchFight && m.persId===m.myPersId,
            effectsKnown:Array.isArray(eff),effects:(eff||[]).filter(e=>Number(e.cnt??e.count??e.stacks??e.stack??1)>0).map(e=>({
                id:String(e.id??e.effectId??e.artikul_id??''),
                name:String(e.title||e.name||e.tooltip||e.label||''),
                image:String(e.pic||e.image||e.icon||e.pict||''),
                count:Number(e.cnt??e.count??e.stacks??e.stack??1)||1})),
            blocked:(popup && result===4 && !fightEndedError) || !!v.messagePopup?.parent,
            errorText:popup && result===4 && !fightEndedError ? String(p.middleLabel?.text||'Oyun hatası') : ''};
    }
    return s;
}
if (operation==='listAll') {
    if (!hunt) return {wait:true,error:'Avlan alanı açık değil.',region:regionInfo()};
    const v=hunt.main.view,left=Number(v.scr_horz?.current)||0,top=Number(v.scr_vert?.current)||0;
    const width=Number(v.fld_visible_WI)||0,height=Number(v.fld_visible_HE)||0;
    const rows=Object.values(hunt.m.Objects||{}).filter(o=>o&&o.type==='bot').map(o=>({
        id:String(o.id||''),artikulId:String(o.artikul_id||''),sk:String(o.sk||''),
        name:String(o.name||''),level:Number(o.level||0),x:Number(o.x||0),y:Number(o.y||0),
        busy:Number(o.fight_id||0)!==0,hidden:Number(o.hidden||0)!==0,
        rendered:!!o.mc?.parent && (typeof o.mc.inFocus!=='function' || !!o.mc.circle),
        visible:Number(o.x)>=left && Number(o.x)<=left+width && Number(o.y)>=top && Number(o.y)<=top+height
    }));
    return {ok:true,region:regionInfo(),rows};
}
if (operation==='battleEffects') return {ok:true,items:battleEffectRows()};\nif (operation==='potionScan') {const scan=potionScanRows();return {ok:true,items:scan.rows,diagnostics:scan.diagnostics};}
if (operation==='eventsOpen') {
    const page=eventPageSnapshot(true);
    if(page.ok||page.openedMy||page.page)return page;
    const eventFrame=frames.find(w=>{try{return /\/user_event\.php$/i.test(String(w.location.pathname||''))}catch(_){return false}});
    if(eventFrame){try{eventFrame.location.href='/user_event.php?mode=events_my';return {ok:true,opened:true,direct:true}}catch(_){}}
    const contentFrame=frames.find(w=>{try{const path=String(w.location.pathname||'');return /\/(?:user|area|info|instance)\.php$/i.test(path)&&!/(?:^|\/)(?:cht|fight|hunt)(?:_|\.)/i.test(path)}catch(_){return false}});
    if(contentFrame){try{contentFrame.location.href='/user_event.php?mode=events_my';return {ok:true,opened:true,direct:true}}catch(_){}}
    const items=menu?.main?.view?.items||[];
    const eventItem=items.find(item=>String(item?.data?.pict||'')==='p_event'||norm(menu?.m?.labels?.[item?.data?.label]||'')==='events');
    if(!eventItem||typeof eventItem.clickHandler!=='function')return {wait:true,error:'Events sarı bayrak düğmesi bulunamadı.'};
    eventItem.clickHandler.call(eventItem);return {ok:true,opened:true};
}
if (operation==='eventsScan') return eventPageSnapshot(true);
if (operation==='diagnose') {
    return {frames:frames.length, gameFrames:frames.map(w=>{
        let path='';try{path=String(w.location.pathname||'')}catch(_){}
        const c=w.canvas, b=c?.app?.battle;
        return {path,battleModel:!!b?.model,battleFound:!!battle&&battle.w===w,
            eventManager:!!c?.EventManager,events:!!c?.EventManager?.events};
    })};
}
if (operation==='state') return state();
if (operation==='recoverScene') {
    const wantedScene=String(input.scene||''),pattern=wantedScene==='battle'?/\/fight\.php$/i:wantedScene==='hunt'?/\/hunt\.php$/i:null;
    if(!pattern)return {error:'Kurtarılacak oyun ekranı belirlenemedi.'};
    const matches=frames.filter(w=>{try{return pattern.test(String(w.location.pathname||''))}catch(_){return false}});
    if(matches.length!==1)return {wait:true,reason:'Takılan oyun ekranı kesin olarak belirlenemedi.'};
    try{matches[0].location.reload();return {ok:true,scene:wantedScene}}
    catch(e){return {wait:true,reason:'Oyun ekranı yenilenemedi: '+String(e?.message||e)}}
}
if (captcha()) return {error:'İnsan doğrulaması çıktı. Oyunda kendin tamamla; program durdu.'};
if (operation==='cancelBusy') {
    const button=busyCancelButton();
    if (!button) return {wait:true};
    button.click();return {ok:true};
}
if (operation==='exitDeath') {
    if (!battle || !state().battle.own || !state().battle.dead) return {wait:true};
    const p=battle.main.view.mainPopup;
    if (!p?.parent || !p.closeButton?.visible) {
        if (battle.m.canLeaveFight && typeof battle.main.view.showMainPopup==='function') battle.main.view.showMainPopup(7);
        return {wait:true};
    }
    if (![1,2,7].includes(Number(p.currentState))) return {wait:true};
    battle.c.EventManager.dispatchEvent(battle.c.ui.ButtonEvent.EVENT_CLICK,p.closeButton);
    return {ok:true};
}
if (operation==='shadowCall') {
    if (!battle) return {wait:true};
    const st=state().battle;
    if (!st.own || st.dead || st.ended) return {wait:true};
    if (st.enemyCount<2) return {ok:true,skipped:true};
    const confirm=shadowCallButton();
    if(confirm){confirm.click();return {ok:true,confirmed:true};}
    if(st.blocked)return {wait:true};
    const shadow=battle.main.view.shadow;
    if(!battle.m.shadowSummonable || !battle.m.shadowAvailable || !shadow?.parent || shadow.visible===false ||
        typeof shadow.clickHandler!=='function')return {ok:true,unavailable:true};
    shadow.clickHandler();
    return {ok:true,opened:true};
}
if (operation==='mountOpen') {
    if (!battle) return {wait:true};
    const st=state().battle;
    if (!st.own || st.dead || st.ended || st.enemyCount<2) return {wait:true};
    if (typeof battle.main.sendData!=='function') return {ok:true,unavailable:true};
    battle.main.sendData('items_right','OpenMount@ ');
    return {ok:true,opened:true};
}
if (operation==='rightOpen') {
    if (battle || locationView?.m.USER_GHOST || !right) return {wait:true};
    const v=right.main.view;
    if (!v.switchButton?.parent) return {wait:true};
    if (!v.switchButton.opened) {v.switchClickHandler();return {wait:true};}
    return v.itemsPanel?.interactiveChildren?{ok:true}:{wait:true};
}
if (operation==='effectTrackerState') {
    const effects=livePlayerEffects(),items=rightPocketRows();
    return {ok:true,inBattle:!!battle,ghost:!!locationView?.m.USER_GHOST,effectsKnown:effects.known,
        effects:effects.rows,prozioEffect:effects.prozio,rightItems:items,prozioItem:items.find(row=>row.isProzio)||null};
}
if (operation==='effectUseProzio') {
    if (battle) return {wait:true,reason:'Savaşın bitmesi bekleniyor.'};
    if (locationView?.m.USER_GHOST) return {wait:true,reason:'Karakter ölü durumdayken ProZio / Sentrido kullanılmadı.'};
    if (!right) return {wait:true,reason:'Sağ cep henüz yüklenmedi.'};
    const effects=livePlayerEffects();
    if(!effects.known)return {wait:true,reason:'Canlı efekt verisi henüz yüklenmedi.'};
    if(effects.prozio&&Number(effects.prozio.remainingSec)>0)return {wait:true,active:true,effect:effects.prozio,reason:'Magic Aureole etkisi hâlâ aktif.'};
    const rows=rightPocketRows(),wanted=rows.find(row=>row.isProzio),panel=right.main.view.itemsPanel;
    if(!wanted)return {error:'Sağ cepte ProZio veya Sentrido bulunamadı.',rightItems:rows};
    const renderer=panel?.list?.items?.[wanted.index];
    if(!right.main.view.switchButton?.parent)return {wait:true,reason:'Sağ cep düğmesi henüz hazır değil.'};
    if(!right.main.view.switchButton.opened){right.main.view.switchClickHandler();return {wait:true,opening:true,reason:'Sağ cep açılıyor.'};}
    if(!panel?.interactiveChildren||!renderer?.data||typeof renderer.clickHandler!=='function')return {wait:true,reason:'ProZio / Sentrido yuvası hazırlanıyor.'};
    if(Number(renderer.data.cnt)<=0&&!kaliteliProzio(renderer.data))return {error:'Sağ cepteki ProZio / Sentrido kullanılamıyor.'};
    const result={ok:true,slot:wanted.slot,id:wanted.id,title:wanted.title,before:wanted.count};
    renderer.clickHandler();
    return result;
}
if (operation==='rightUse') {
    if ((battle && !state().battle?.ended) || locationView?.m.USER_GHOST || !right) return {wait:true};
    const view=right.main.view,panel=view.itemsPanel,rows=rightPocketRows();
    if (!view.switchButton?.opened) { if(typeof view.switchClickHandler==='function')view.switchClickHandler(); return {wait:true,opening:true}; }
    if (!panel?.interactiveChildren) return {wait:true};
    // Savaş sonrası yalnız sağ cepteki ilk iki hızlı yuvadan, ProZio/Sentrido olmayan dolu eşya seçilir.
    const food=rows.filter(row=>row.index<=1&&!row.isProzio&&Number(row.count)>0)[0];
    const item=food?panel?.list?.items?.[food.index]:null;
    if (!food || !item?.data || typeof item.clickHandler!=='function')
        return {ok:true,id:'',before:0,skipped:true,prozioExcluded:rows.some(row=>row.index<=1&&row.isProzio)};
    const result={ok:true,slot:food.slot,id:food.id,before:food.count,title:food.title,nonStackable:false};
    item.clickHandler();return result;
}
if (operation==='revive') {
    if (battle) return {wait:true};
    if (!locationView?.m.USER_GHOST) return {wait:true};
    const popup=locationView.main.view.resurrectWindow;
    if (!popup?.parent) return {wait:true};
    const choices=(popup.items||[]).filter(item=>{
        if(item?.visible===false||item?.enabled===false||item?.data?.enabled===false||typeof item?.clickHandler!=='function')return false;
        const title=norm(String(item.data?.title||item.data?.name||'')),price=Number(item.data?.price??item.data?.cost??NaN);
        const fifteen=price===15||/^(?:resurrect(?:ion)? for |diril(?:t|me)? )?15(?:[.,]0+)?(?: silver| gumus)?$/.test(title);
        return Number(item.data?.id)===1&&fifteen&&!/(?:gold|altin)/.test(title);
    });
    if (choices.length!==1) return {error:'15 gümüşlük dirilme seçeneği kesin olarak belirlenemedi; yanlış seçeneğe basılmadı.'};
    choices[0].clickHandler();return {ok:true,price:15};
}
if (operation==='openRevive') {
    if (battle) return {wait:true};
    if (!locationView?.m.USER_GHOST) return {wait:true};
    const view=locationView.main.view,popup=view.resurrectWindow;
    if(popup?.parent)return {ok:true,already:true};
    if(typeof view.buildResurect==='function'){
        try{view.buildResurect();return {ok:true,opened:true}}
        catch(e){return {wait:true,reason:'Dirilme ekranı hazırlanıyor: '+String(e?.message||e)}}
    }
    if(menu){
        const items=Object.values(menu.m.itemsById||{}),labelOf=i=>norm(menu.m.labels?.[i.label]||i.label);
        const choices=items.filter(i=>/^(?:location|region|bolge)$/.test(labelOf(i))||/^(?:location|region|town|place)$/.test(norm(i.pict||''))||/(?:location|area)\.php/i.test(String(i.command||'')));
        if(choices.length===1){menu.main.executeMenuId(choices[0].id);return {ok:true,opened:true,via:'region'}}
    }
    return {wait:true,reason:'Bölge/dirilme ekranının hazırlanması bekleniyor.'};
}
if (operation==='scan') {
    if (!hunt || battle) return {wait:true};
    const v=hunt.main.view;
    if (!v.flds_cont?.interactiveChildren || v.popup?.parent) return {wait:true};
    const h=v.scr_horz,vert=v.scr_vert;
    // Some game builds report isDisabled() for a visible, scrollable map bar.
    // Use the live range and the game's own scroll handlers instead.
    const hEnabled=!!h && typeof v.scrollHandlerH==='function' && Number.isFinite(Number(h.max)) && Number(h.max)>0;
    const vEnabled=!!vert && typeof v.scrollHandlerV==='function' && Number.isFinite(Number(vert.max)) && Number(vert.max)>0;
    if (!hEnabled && !vEnabled) return {stationary:true,xDirection:1,wrapped:false};
    const maxX=hEnabled?Math.max(0,Number(h.max)||0):0,maxY=vEnabled?Math.max(0,Number(vert.max)||0):0;
    const beforeX=hEnabled?(Number(h.current)||0):0,beforeY=vEnabled?(Number(vert.current)||0):0;
    const stepX=Math.max(60,Math.round((Number(v.fld_visible_WI)||120)*.55));
    const stepY=Math.max(60,Math.round((Number(v.fld_visible_HE)||120)*.55));
    let xDirection=Number(input.xDirection??input.direction)<0?-1:1,wrapped=false,nextX=beforeX,nextY=beforeY;
    if(hEnabled&&maxX>0){
        const candidate=beforeX+xDirection*stepX;
        const edge=xDirection>0?candidate>=maxX:candidate<=0;
        nextX=edge?(xDirection>0?maxX:0):candidate;
        if(edge){
            if(vEnabled&&beforeY<maxY-1){nextY=Math.min(maxY,beforeY+stepY);xDirection*=-1}
            else{nextX=0;nextY=0;xDirection=1;wrapped=true}
        }
    }else if(vEnabled){
        if(beforeY>=maxY-1){nextY=0;wrapped=true}else nextY=Math.min(maxY,beforeY+stepY);
    }
    try {
        if(hEnabled){h.current=Math.max(0,Math.min(maxX,nextX));v.scrollHandlerH()}
        if(vEnabled){vert.current=Math.max(0,Math.min(maxY,nextY));v.scrollHandlerV()}
    }
    catch (e) {return {wait:true,reason:'Harita çizimi henüz hazır değil: '+String(e.message)};}
    const nowX=hEnabled?(Number(h.current)||0):0,nowY=vEnabled?(Number(vert.current)||0):0;
    return {ok:true,moved:nowX!==beforeX||nowY!==beforeY,xDirection,wrapped,
        positionX:nowX,positionY:nowY,maxX,maxY,stepX,stepY};
}
if (operation==='scanReset') {
    if (!hunt || battle) return {wait:true};
    const v=hunt.main.view;
    if (!v.flds_cont?.interactiveChildren || v.popup?.parent) return {wait:true};
    const h=v.scr_horz,vert=v.scr_vert;
    try {
        if(h&&typeof v.scrollHandlerH==='function'&&Number(h.max)>0){h.current=0;v.scrollHandlerH()}
        if(vert&&typeof v.scrollHandlerV==='function'&&Number(vert.max)>0){vert.current=0;v.scrollHandlerV()}
    } catch(e) {return {wait:true,reason:'Harita başlangıç konumuna hazırlanıyor: '+String(e.message)}}
    return {ok:true,xDirection:1,positionX:0,positionY:0};
}
if (operation==='hunt') {
    if (!hunt) return {error:'Av alanı açık değil.'};
    const v=hunt.main.view;
    if (!v.flds_cont?.interactiveChildren || v.popup?.parent) return {wait:true};
    const o=Object.values(hunt.m.Objects||{}).find(o=>String(o.id)===String(input.id) && o.type==='bot');
    if (!o || !targetMatch(o) || Number(o.fight_id||0)!==0 || Number(o.hidden||0)!==0)
        return {error:'Hedef değişti veya artık uygun değil. Yeni listeden seçilmeli.'};
    if (!o.mc?.parent || typeof o.mc.select!=='function' || typeof o.mc.sensorDoubleClickHandler!=='function') return {wait:true,reason:'Hedef ekranda çizilene kadar bekleniyor.'};
    if (typeof o.mc.inFocus==='function' && !o.mc.circle) return {wait:true,reason:'Hedef seçilebilir konuma gelene kadar bekleniyor.'};
    const previous=v.current_object?.mc;
    if (previous && typeof previous.unFocus==='function' && !previous.circle) return {wait:true,reason:'Önceki hedef seçimi bırakılıyor.'};
    // The target is already visible; avoid recentering during asynchronous map loading.
    try {o.mc.select(1);}
    catch(e) {return {wait:true,reason:'Hedef çizimi henüz hazır değil: '+String(e.message)};}
    // select() oyun tarafında gecikmeli işlenebilir. Önceki seçili yaratığa
    // çift tıklamamak için renderer gerçekten bu hedefe geçmeden saldırma.
    if (v.current_object?.mc!==o.mc) return {wait:true,reason:'Doğru hedef seçimi doğrulanıyor.'};
    if (!targetMatch(v.current_object)) return {error:'Seçili yaratık istenen hedefle eşleşmiyor.'};
    o.mc.sensorDoubleClickHandler();
    return {ok:true,id:String(o.id)};
}
if (operation==='potion') {
    if (!battle || !left || !left.m.inBattle) return {error:'Savaş iksirleri hazır değil.'};
    const st=state().battle;
    if (st.id!==String(input.fight) || st.ended || !st.own || st.blocked) return {error:'Savaş durumu değişti.'};
    if (input.kind==='giant') {
        const mode=String(input.giantMode||'');
        if (mode==='multi' && Number(st.enemyCount)<2) return {error:'Dev iksiri engellendi: savaşta 2 aktif yaratık yok.'};
        if (mode==='single' && Number(st.enemyCount)!==1) return {error:'Dev iksiri engellendi: savaş tek yaratıklı değil.'};
        if (mode!=='multi' && mode!=='single') return {error:'Dev iksiri engellendi: geçerli kullanım kuralı yok.'};
    }
    const row=slotRows().find(r=>input.itemId ? r.id===String(input.itemId) : r.slot===Number(input.slot));
    if (!row || row.count<=0) return {error:'Gereken iksir bitmiş: '+input.slot};
    // The panel has already classified the item from the live Battle Effects
    // catalogue and passes its exact unique id. Do not infer type from a slot:
    // every recognized potion may be placed in any combat slot.
    if (!input.itemId) return {error:'Kullanılacak iksirin benzersiz kimliği bulunamadı.'};
    if (!row.ready) return {wait:true};
    const renderers=left.main.view.list.items.flatMap(r=>r.items||[]);
    const item=renderers.find(r=>String(r.data?.id)===row.id && typeof r.clickHandler==='function');
    if (!item || typeof item.clickHandler!=='function') return {error:'İksir düğmesi bulunamadı.'};
    item.clickHandler();
    return {ok:true,id:row.id,before:row.count};
}
if (operation==='kroffdorCharm') {
    if (!battle || !left || !left.m.inBattle) return {error:'Sol cep savaş eşyaları hazır değil.'};
    const st=state().battle;
    if (st.id!==String(input.fight)||st.ended||!st.own||st.blocked)return {error:'Scroll için savaş durumu değişti.'};
    const renderers=(left.main.view.list?.items||[]).flatMap(row=>row.items||[]);
    const rows=slotRows();
    const charmRow=rows.find(row=>{
        const s=norm(String(row.title||'')+' '+String(row.artikulId||'')+' '+String(row.image||''));
        return Number(row.count)>0&&(String(row.artikulId)==='4919'||/(?:scroll of )?charm dispersal|scroll.{0,16}charm|20080105 tma2/.test(s));
    });
    const item=charmRow?renderers.find(renderer=>String(renderer?.data?.id??'')===String(charmRow.id)&&typeof renderer?.clickHandler==='function'):null;
    if(!item){
        const available=rows.map(row=>({slot:row.slot,id:row.id,artikulId:row.artikulId,title:row.title,image:row.image,count:row.count}));
        return {error:'Sol cepte artikul 4919 Scroll of Charm Dispersal bulunamadı.',available};
    }
    const row=charmRow;
    const count=Number(row?.count??item.data?.count??item.data?.cnt??item.data?.quantity??0),cooldown=Number(row?.cooldown??item.cooldown?.progress??0),cooldownText=Number.parseFloat(String(row?.cooldownText??item.cooldownField?.text??'').replace(',','.'))||0;
    if(count<=0)return {error:'Scroll of Charm Dispersal bitmiş.'};
    if(item.disabled||cooldown>0||cooldownText>0)return {wait:true,reason:'Scroll of Charm Dispersal bekleme süresinde.',itemId:String(item.data?.id??''),artikulId:String(item.data?.artikul_id??item.data?.artikulId??'')};
    // This is a targeted scroll. Select our character with the game's own
    // level-label handler (the round level number), confirm self focus on the
    // next tick, and only then click the scroll.
    const selfId=String(battle.m.persId??'');
    if(!selfId)return {error:'Kendi karakter kimliği okunamadı; tomar hedefi seçilemedi.'};
    if(String(battle.m.persInFocus??'')!==selfId){
        if(typeof battle.main.handlerPersLevelClick!=='function'||typeof battle.main.persFocus!=='function')return {error:'Kendi seviye yazısına tıklama işlevi bulunamadı.'};
        battle.main.handlerPersLevelClick({});
        battle.main.persFocus(Number(selfId));
        return {wait:true,selectedSelf:true,reason:'Kendi seviye yazısı seçildi; tomar kullanımı doğrulanıyor.',selfId};
    }
    item.clickHandler();
    return {ok:true,selfTargeted:true,selfId,id:String(item.data?.id??''),artikulId:String(item.data?.artikul_id??item.data?.artikulId??''),before:count,title:String(item.data?.title||item.data?.name||'')};
}
if (operation==='setBlock') {
    if (!battle) return {wait:true};
    const st=state().battle, desired=!!input.enabled;
    if (st.id!==String(input.fight) || !st.own || st.dead || st.ended || st.blocked) return {wait:true};
    if (st.defended===desired) return {ok:true,already:true,defended:st.defended};
    if (typeof battle.main.handlerBlockSwitch!=='function' ||
        (typeof battle.main.isInAttackMode==='function' && !battle.main.isInAttackMode()) ||
        Date.now()-Number(battle.m.blockTime||0)<5000) return {wait:true};
    battle.main.handlerBlockSwitch({});
    return {ok:true,defended:desired};
}
if (operation==='useSpecialPoison') {
    if (!battle || !left || !left.m.inBattle) return {error:'Savaş eşyaları hazır değil.'};
    const st=state().battle, allTargets=pvpPoisonTargets(),manualTargets=pvpManualTargets(),preferredId=String(input.preferredTargetId||''),selectedOnly=input.selectedOnly===true,level20Target=allTargets.find(row=>Number(row.level)===20),target=preferredId?(selectedOnly?manualTargets:allTargets).find(row=>row.id===preferredId):selectedOnly?null:(level20Target||allTargets[0]);
    if (!st || st.id!==String(input.fight) || !st.own || st.ended || st.blocked) return {error:'Özel zehir için savaş durumu değişti.'};
    if (!target) return {wait:true,preferredMissing:!!preferredId,selectionRequired:selectedOnly&&!preferredId,reason:preferredId?'Seçtiğin rakip artık savaşta değil.':selectedOnly?'Seçili kişiye tekrar modu açık; bir rakibi senin seçmen bekleniyor.':'Uygun Invisible/Niewidka hedef yok.'};
    const row=specialPoisonRow();
    if (!row) return {error:'Special Poison / Özel zehirlenme parşömeni bulunamadı.'};
    if (!row.ready) return {wait:true,reason:'Sol cepteki Special Poison süresi devam ediyor.',remaining:Number(row.cooldownRemaining)||0,target};
    if (String(battle.m.persInFocus)!==target.id) {
        if (typeof battle.main.sendData!=='function' || typeof battle.main.persFocus!=='function') return {error:'Savaş hedefi seçme işlevi bulunamadı.'};
        battle.main.sendData('mem','pers_focus@'+target.id);
        battle.main.persFocus(Number(target.id));
        return {wait:true,selected:true,target};
    }
    const renderers=left.main.view.list.items.flatMap(r=>r.items||[]);
    const item=renderers.find(r=>String(r.data?.id)===row.id && typeof r.clickHandler==='function');
    if (!item) return {error:'Special Poison düğmesi bulunamadı.'};
    item.clickHandler();
    return {ok:true,target,itemId:row.id,before:row.count,cooldownRemaining:Number(row.cooldownRemaining)||0};
}
if (operation==='attack') {
    if (!battle) return {error:'Savaş açık değil.'};
    const st=state().battle, requested=Number(input.direction);
    if (![1,2,3].includes(requested) || st.id!==String(input.fight) || !st.own || st.ended || st.blocked) return {error:'Vuruş için savaş durumu uygun değil.'};
    if (!st.ready) return {wait:true,reason:'Vuruş animasyonu veya açık saldırı bölgesi bekleniyor.'};
    // Süper vuruş dizisini bozmamak için seçili yönü başka bir yönle değiştirme.
    // İstenen yön o karede hazır değilse bir sonraki güncellemeyi bekle.
    if (!st.canAttack[requested-1]) return {wait:true,reason:'Seçili süper vuruş yönü hazırlanıyor.',direction:requested};
    const direction=requested;
    try { battle.main.handlerAttack({params:direction}); }
    catch(e) { return {error:'Vuruş komutu gönderilemedi: '+String(e?.message||e)}; }
    // centerVisible aynı görüntü karesinde değişmeyebilir. handlerAttack çağrısı
    // başarılıysa vuruş gönderilmiş sayılır ve kombo ilerletilir.
    return {ok:true,direction,requested,attackTime:Number(battle.m.attackTime)};
}
if (operation==='spell') {
    if (!battle) return {error:'Savaş açık değil.'};
    const st=state().battle, slotId=Number(input.slot||1);
    if (st.id!==String(input.fight) || !st.own || st.ended || st.blocked) return {error:'Büyü için savaş durumu uygun değil.'};
    const selected=(st.spellSlots||[]).find(row=>Number(row.slot)===slotId);
    if (!st.ready || !st.mageMode || !selected?.ready) return {wait:true,reason:selected?'Büyünün mana veya bekleme süresi hazır değil.':'Seçilen büyü yuvası açık değil.'};
    const spell=battle.main.view.centerView?.cSpells?.slots?.[slotId];
    if (!spell || typeof spell.handlerClick!=='function') return {error:'Seçilen büyü yuvası bulunamadı.'};
    spell.handlerClick();
    return {ok:true,slot:slotId,title:selected.title||''};
}
if (operation==='magicMode') {
    if (!battle) return {error:'Savaş açık değil.'};
    const st=state().battle,desired=!!input.enabled;
    if (st.id!==String(input.fight)||!st.own||st.ended||st.blocked)return {wait:true};
    if (st.mageMode===desired)return {ok:true,already:true,mageMode:st.mageMode};
    const dot=battle.main.view.centerView?.cDot;
    if (!dot||typeof dot.handlerBtnClick!=='function')return {error:'Mavi büyü geçiş düğmesi oyunda bulunamadı.'};
    if (!st.ready||dot.btIsOn===false)return {wait:true,reason:'Mavi büyü geçiş düğmesi hazırlanıyor.'};
    const before=Number(dot.dotClickTime)||0;
    dot.handlerBtnClick();
    const accepted=(Number(dot.dotClickTime)||0)>before;
    return accepted?{ok:true,changed:true,mageMode:desired}:{wait:true,reason:'Oyun mavi büyü düğmesini henüz kabul etmedi.'};
}
if (operation==='return') {
    if (!menu) return {error:'Üst menü hazır değil.'};
    if (battle && !state().battle.ended) return {error:'Dövüş bitmeden av alanına dönülmedi.'};
    const options=Object.values(menu.m.itemsById||{}).filter(i=>
        i.pict==='hunt' || norm(menu.m.labels?.[i.label] || i.label)==='avlan' ||
        norm(menu.m.labels?.[i.label] || i.label)==='avlanma' || /hunt\.php/.test(i.command||''));
    if (options.length!==1) return {error:'Ayı / Avlan menüsü kesin olarak bulunamadı.'};
    menu.main.executeMenuId(options[0].id);return {ok:true};
}
if (operation==='craft') {
    if (battle && !state().battle.ended) return {wait:true,error:'Dövüş bitmeden meslek ekranına geçilmedi.'};
    if (menu) {
        const items=Object.values(menu.m.itemsById||{}), labelOf=i=>norm(menu.m.labels?.[i.label]||i.label);
        const exact=items.filter(i=>/service_craft\.php/i.test(String(i.command||'')));
        const named=items.filter(i=>/profession|meslek/i.test(String(i.pict||''))||/^(professions?|meslekler?)$/.test(labelOf(i)));
        const options=exact.length?exact:named;
        if (options.length===1) {menu.main.executeMenuId(options[0].id);return {ok:true,id:String(options[0].id),menu:'top'};}
    }
    if (right) {
        const options=(right.main.view.menuContainer?.children||[]).filter(item=>(item.children||[]).some(child=>(child.texture?.textureCacheIds||[]).some(id=>/right\/prof_image\.png/i.test(String(id)))));
        if (options.length===1&&typeof right.main.menuClickHandler==='function') {right.main.menuClickHandler({params:{id:options[0].id}});return {ok:true,id:String(options[0].id),menu:'right'};}
    }
    return {wait:true,error:'Meslekler menüsü kesin olarak bulunamadı.'};
}
return {error:'Bilinmeyen işlem.'};


// Oyunun kendi kaynak toplama arayuzunu kullanan istemci ici kopru.
const operation = arguments[0], input = arguments[1] || {};
const frames = [];
function walk(w, depth) {
    if (depth > 6) return;
    try {
        if (!['warofdragons.com', 'www.warofdragons.com'].includes(w.location.hostname)) return;
        frames.push(w);
        for (let i = 0; i < w.frames.length; i++) walk(w.frames[i], depth + 1);
    } catch (_) {}
}
walk(window, 0);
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
        for (const holder of [app?.location?.model,app?.hunt?.model,app?.avatar?.model,app?.topMenu?.model].filter(Boolean)) {
            let name='',id='';
            for(const key of nameKeys){const value=holder?.[key];if(typeof value==='string'&&value.trim()&&!/^https?:/i.test(value)){name=value.trim();break;}}
            for(const key of idKeys){const value=holder?.[key];if(value!==undefined&&value!==null&&String(value).trim()){id=String(value);break;}}
            if(name&&name.length<100)return {name,id};
        }
    }
    return {name:'Bilinmeyen Bölge',id:''};
}
function context() {
    for (const w of frames) {
        const m = w.canvas?.app?.hunt?.model;
        const view = m?.farm?.baseLnk;
        if (m && view) return { w, m, view, farm: m.farm };
    }
    return null;
}
const ctx = context();
function ensureObserver() {
    if (!ctx) return 0;
    if (!ctx.farm.__clientBotObserver) {
        const state = { seq: 0, rows: [] };
        ctx.farm.__clientBotObserver = state;
        const original = ctx.farm.parse_attr;
        ctx.farm.parse_attr = function(attrs) {
            const row = { seq: ++state.seq, action: 'chek' };
            for (const key of ['num', 'farm', 'status', 'ctime', 'ftime', 'stime', 'msg', 'first_farmer'])
                row[key] = attrs[key] ? attrs[key].value : null;
            state.rows.push(row);
            state.rows = state.rows.slice(-80);
            return original.call(this, attrs);
        };
    }
    return ctx.farm.__clientBotObserver.seq;
}
function captcha() {
    // Oyunun kendi FarmingUpdater kodu da yalnız winCaptcha.isActive alanını
    // kullanıyor. Sayfanın tamamındaki yazıları taramak bot günlüğündeki eski
    // "Skill check" metnini gerçek doğrulama sanıp kalıcı yanlış alarm üretiyordu.
    const windows=[ctx?.view?.winCaptcha,ctx?.farm?.baseLnk?.winCaptcha];
    if(windows.some(win=>win&&(win.isActive===true||win._isActive===true)))return true;
    for (const w of frames) {
        try {
            for (const el of w.document.querySelectorAll('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],input[name*="captcha"]'))
                if (el.getClientRects().length && w.getComputedStyle(el).visibility !== 'hidden') return true;
        } catch (_) {}
    }
    return false;
}
function ready() {
    return !!ctx?.view?.flds_cont?.interactiveChildren && !(ctx.view.popup && ctx.view.popup.parent);
}
if (operation === 'state') {
    if (!ctx) return { ready: false, captcha: captcha(), reason: 'Avlan kaynak alanı açık değil.' };
    const seq = ensureObserver();
    const popup=ctx.view.popup;
    const progressActive=!!popup?.parent&&!!popup?.cont_progress&&popup.cont_progress.parent===popup;
    const finishActive=!!popup?.parent&&!!popup?.cont_finish&&popup.cont_finish.parent===popup;
    return { ready: ready(), captcha: captcha(), seq, collecting: progressActive, finished: finishActive,
        currentNum:ctx.view.current_object?.num==null?'':String(ctx.view.current_object.num) };
}
if (operation === 'listAll') {
    if (!ctx) return {wait:true,error:'Avlan kaynak alanı açık değil.',region:regionInfo()};
    const rows=Object.values(ctx.m.Objects||{}).filter(o=>o&&o.type==='farm').map(o=>({
        num:String(o.num||''),artikulId:String(o.artikul_id||''),name:String(o.name||o.title||o.nm||o.mc?.hint?.text||''),
        skill:Number(o.skill||0),quality:Number(o.quality||0),
        x:Number(o.x||0),y:Number(o.y||0),farming:Number(o.farming||0),rendered:!!o.mc?.parent,visible:o.mc?.visible!==false
    }));
    return {ok:true,region:regionInfo(),rows};
}
if (!ctx) return { error: 'Avlan kaynak alanı açık değil.' };
if (captcha()) return { error: 'İnsan doğrulaması çıktı. Kendin tamamlayınca yeniden başlat.' };
if (operation === 'dense') {
    if (!ready()) return { wait: true };
    const used = new Set((input.used || []).map(String));
    const wanted = new Set((input.ids || []).map(String));
    const width = Math.max(1, Number(ctx.view.fld_visible_WI) || 1);
    const height = Math.max(1, Number(ctx.view.fld_visible_HE) || 1);
    const all = Object.values(ctx.m.Objects || {}).filter(o => o && o.type === 'farm' &&
        wanted.has(String(o.artikul_id)) && Number.isFinite(Number(o.x)) && Number.isFinite(Number(o.y)));
    const available = all.filter(o => !used.has(String(o.num)) && Number(o.farming || 0) === 0 &&
        o.mc?.parent && !(o.mc.mark && o.mc.mark.visible));
    if (!available.length) return { ok: true, found: 0, total: all.length };
    let best = null;
    for (const candidate of available) {
        const cx = Number(candidate.x), cy = Number(candidate.y);
        const nearby = available.filter(o => Math.abs(Number(o.x)-cx) <= width*.55 && Math.abs(Number(o.y)-cy) <= height*.55).length;
        if (!best || nearby > best.nearby) best = { num:String(candidate.num),artikulId:String(candidate.artikul_id||''),x: cx, y: cy, nearby };
    }
    const h = ctx.view.scr_horz, v = ctx.view.scr_vert;
    if (h && !h.isDisabled()) { h.current = Math.max(0, Math.min(Number(h.max)||0, best.x-width*.5)); ctx.view.scrollHandlerH(); }
    if (v && !v.isDisabled()) { v.current = Math.max(0, Math.min(Number(v.max)||0, best.y-height*.45)); ctx.view.scrollHandlerV(); }
    return { ok: true, found: available.length, nearby: best.nearby,num:best.num,artikulId:best.artikulId };
}
if (operation === 'start') {
    if (!ready()) return { wait: true };
    const used = new Set((input.used || []).map(String));
    const wanted = new Set((input.ids || []).map(String));
    const left = Number(ctx.view.scr_horz?.current) || 0, top = Number(ctx.view.scr_vert?.current) || 0;
    const obj = Object.values(ctx.m.Objects || {}).find(o => o?.type === 'farm' && wanted.has(String(o.artikul_id)) &&
        !used.has(String(o.num)) && Number(o.farming || 0) === 0 && o.mc?.parent && !(o.mc.mark && o.mc.mark.visible) &&
        Number(o.x) >= left && Number(o.x) <= left + Number(ctx.view.fld_visible_WI) &&
        Number(o.y) >= top && Number(o.y) <= top + Number(ctx.view.fld_visible_HE) &&
        typeof o.mc.select === 'function' && typeof o.mc.sensorDoubleClickHandler === 'function');
    if (!obj) return { wait: true };
    const seq = ensureObserver();
    obj.mc.select(1);
    obj.mc.sensorDoubleClickHandler();
    return { ok: true, num: String(obj.num), artikulId:String(obj.artikul_id||''), name:String(obj.name||obj.title||''), seq };
}
if (operation === 'poll') {
    const obs = ctx.farm.__clientBotObserver;
    const rows = (obs?.rows || []).filter(r => Number(r.seq) > Number(input.seq || 0));
    return { captcha: captcha(), rows };
}
if (operation === 'closeFailure') {
    const popup = ctx.view.popup;
    if (!popup?.parent) return { ok: true };
    if (!popup.cont_finish || popup.cont_finish.parent !== popup || typeof popup.exitMouseClickHandler !== 'function')
        return { wait: true };
    popup.exitMouseClickHandler();
    return { ok: true };
}
if (operation === 'cancel') {
    const popup = ctx.view.popup;
    if (!popup?.parent || !popup.cont_progress || popup.cont_progress.parent !== popup ||
        !ctx.view.current_object || String(ctx.view.current_object.num) !== String(input.num) ||
        typeof popup.cancelMouseClickHandler !== 'function') return { wait: true };
    popup.cancelMouseClickHandler();
    return { ok: true };
}
if (operation === 'scan') {
    if (!ready()) return { wait: true };
    const h=ctx.view.scr_horz,v=ctx.view.scr_vert;
    const hEnabled=!!h&&!h.isDisabled(),vEnabled=!!v&&!v.isDisabled();
    if(!hEnabled&&!vEnabled)return {stationary:true,xDirection:1,wrapped:false};
    const maxX=hEnabled?Math.max(0,Number(h.max)||0):0,maxY=vEnabled?Math.max(0,Number(v.max)||0):0;
    const beforeX=hEnabled?(Number(h.current)||0):0,beforeY=vEnabled?(Number(v.current)||0):0;
    const stepX=Math.max(60,Math.round((Number(ctx.view.fld_visible_WI)||120)*.55));
    const stepY=Math.max(60,Math.round((Number(ctx.view.fld_visible_HE)||120)*.55));
    let xDirection=Number(input.xDirection)<0?-1:1,wrapped=false,nextX=beforeX,nextY=beforeY;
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
    if(hEnabled){h.current=Math.max(0,Math.min(maxX,nextX));ctx.view.scrollHandlerH()}
    if(vEnabled){v.current=Math.max(0,Math.min(maxY,nextY));ctx.view.scrollHandlerV()}
    const nowX=hEnabled?(Number(h.current)||0):0,nowY=vEnabled?(Number(v.current)||0):0;
    return {ok:true,moved:nowX!==beforeX||nowY!==beforeY,xDirection,wrapped,
        positionX:nowX,positionY:nowY,maxX,maxY,stepX,stepY};
}
if (operation === 'scanReset') {
    if (!ready()) return { wait: true };
    const h=ctx.view.scr_horz,v=ctx.view.scr_vert;
    const beforeX=Number(h?.current)||0,beforeY=Number(v?.current)||0;
    if(h&&!h.isDisabled()){h.current=0;ctx.view.scrollHandlerH()}
    if(v&&!v.isDisabled()){v.current=0;ctx.view.scrollHandlerV()}
    return {ok:true,moved:beforeX!==0||beforeY!==0,positionX:0,positionY:0,
        maxX:h&&!h.isDisabled()?Math.max(0,Number(h.max)||0):0,maxY:v&&!v.isDisabled()?Math.max(0,Number(v.max)||0):0};
}
return { error: 'Bilinmeyen kaynak işlemi.' };
